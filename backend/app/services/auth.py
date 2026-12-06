"""Accounts: password hashing, sign-in sessions and a simple brake on password guessing.

- Passwords are hashed with scrypt (Python's hashlib, no compiled add-ons) and a random salt.
- A sign-in is a random token in an HttpOnly cookie. Only the token's SHA-256 hash is stored.
- Too many wrong passwords for the same email from the same address are refused for a while.
- "Forgot password" links carry a random one-time token; only its hash is stored, it expires, and
  using it signs out every other browser.
"""
import base64
import hashlib
import hmac
import secrets
import threading
import time
from collections import defaultdict, deque
from datetime import UTC, datetime, timedelta

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from ..models import AuthSession, PasswordReset, User

COOKIE = "eduniti_session"
_N, _R, _P, _LEN = 2**14, 8, 1, 64  # scrypt cost: about 16 MB of memory per hash


def _b64(b: bytes) -> str:
    return base64.b64encode(b).decode()


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    key = hashlib.scrypt(password.encode(), salt=salt, n=_N, r=_R, p=_P, dklen=_LEN)
    return f"scrypt${_N}${_R}${_P}${_b64(salt)}${_b64(key)}"


def verify_password(password: str, stored: str) -> bool:
    try:
        algo, n, r, p, salt, key = stored.split("$")
        if algo != "scrypt":
            return False
        want = base64.b64decode(key)
        got = hashlib.scrypt(password.encode(), salt=base64.b64decode(salt), n=int(n), r=int(r), p=int(p), dklen=len(want))
        return hmac.compare_digest(got, want)
    except (ValueError, TypeError):
        return False


# Used when an email is unknown, so a wrong email takes as long to check as a wrong password.
_DUMMY_HASH = hash_password(secrets.token_urlsafe(16))


def _token_hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def _now() -> datetime:
    return datetime.now(UTC)


def normalise_email(email: str) -> str:
    return email.strip().lower()


def find_user(session: Session, email: str) -> User | None:
    return session.scalar(select(User).where(User.email == normalise_email(email)))


def create_user(session: Session, name: str, email: str, password: str) -> User:
    user = User(name=name.strip(), email=normalise_email(email), password_hash=hash_password(password), created_at=_now())
    session.add(user)
    session.flush()
    return user


NO_PASSWORD = "none"  # stored for accounts made with Google: verify_password never accepts it


def google_user(session: Session, sub: str, email: str, name: str) -> User:
    """The account for this Google person: found by Google id, else linked to the account with the
    same (Google-verified) email, else a new account without a password."""
    user = session.scalar(select(User).where(User.google_sub == sub))
    if user is None:
        user = find_user(session, email)
        if user is not None:
            user.google_sub = sub
        else:
            user = User(name=name, email=normalise_email(email), password_hash=NO_PASSWORD,
                        google_sub=sub, created_at=_now())
            session.add(user)
            session.flush()
    return user


def has_password(user: User) -> bool:
    return user.password_hash.startswith("scrypt$")


def check_login(session: Session, email: str, password: str) -> User | None:
    user = find_user(session, email)
    if user is None:
        verify_password(password, _DUMMY_HASH)
        return None
    return user if verify_password(password, user.password_hash) else None


def start_session(session: Session, user: User, days: int) -> str:
    """Creates a sign-in and returns the token for the cookie. Also clears this user's expired sign-ins."""
    session.execute(delete(AuthSession).where(AuthSession.user_id == user.id, AuthSession.expires_at < _now()))
    token = secrets.token_urlsafe(32)
    session.add(AuthSession(token_hash=_token_hash(token), user_id=user.id, created_at=_now(), expires_at=_now() + timedelta(days=days)))
    return token


def user_for_token(session: Session, token: str | None) -> User | None:
    if not token or len(token) > 200:
        return None
    s = session.get(AuthSession, _token_hash(token))
    if s is None:
        return None
    expires = s.expires_at if s.expires_at.tzinfo else s.expires_at.replace(tzinfo=UTC)  # SQLite drops the zone
    if expires < _now():
        session.delete(s)
        session.commit()
        return None
    return s.user


def end_session(session: Session, token: str | None) -> None:
    if token:
        session.execute(delete(AuthSession).where(AuthSession.token_hash == _token_hash(token)))


def start_reset(session: Session, user: User, minutes: int) -> str:
    """Creates a one-time reset token, replacing any earlier unused one, and returns it for the link."""
    session.execute(delete(PasswordReset).where(PasswordReset.user_id == user.id))
    token = secrets.token_urlsafe(32)
    session.add(PasswordReset(token_hash=_token_hash(token), user_id=user.id, created_at=_now(),
                              expires_at=_now() + timedelta(minutes=minutes)))
    return token


def use_reset(session: Session, token: str) -> User | None:
    """The user a valid reset token belongs to. The token is spent either way: it works once."""
    if not token or len(token) > 200:
        return None
    r = session.get(PasswordReset, _token_hash(token))
    if r is None:
        return None
    user = r.user_id
    session.execute(delete(PasswordReset).where(PasswordReset.user_id == user))
    expires = r.expires_at if r.expires_at.tzinfo else r.expires_at.replace(tzinfo=UTC)
    if expires < _now():
        session.commit()
        return None
    return session.get(User, user)


def set_password(session: Session, user: User, password: str, keep_token: str | None = None) -> None:
    """Changes the password and signs out every browser except the one holding keep_token."""
    user.password_hash = hash_password(password)
    q = delete(AuthSession).where(AuthSession.user_id == user.id)
    if keep_token:
        q = q.where(AuthSession.token_hash != _token_hash(keep_token))
    session.execute(q)


def reset_email(name: str, link: str, minutes: int, lang: str) -> tuple[str, str]:
    """Subject and plain text of the "forgot password" email."""
    if lang == "hi":
        return ("अपना EduNiti पासवर्ड बदलें", f"""नमस्ते {name},

किसी ने आपके EduNiti खाते के लिए नया पासवर्ड माँगा है। नया पासवर्ड चुनने के लिए यह लिंक खोलें:

{link}

यह लिंक {minutes} मिनट तक और सिर्फ़ एक बार काम करेगा। अगर आपने यह नहीं माँगा था, तो इस ईमेल को अनदेखा करें; आपका पासवर्ड नहीं बदलेगा।

EduNiti""")
    return ("Reset your EduNiti password", f"""Hi {name},

Someone asked to reset the password for your EduNiti account. Open this link to choose a new one:

{link}

The link works once, for {minutes} minutes. If you didn't ask for this, ignore this email; your password stays the same.

EduNiti""")


class LoginLimiter:
    """Counts wrong passwords per (address, email). Kept in memory: enough for one server process."""

    def __init__(self, attempts: int, window_minutes: int):
        self.attempts = attempts
        self.window = window_minutes * 60
        self._fails: dict[tuple[str, str], deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def _recent(self, key: tuple[str, str]) -> deque[float]:
        q = self._fails[key]
        cutoff = time.monotonic() - self.window
        while q and q[0] < cutoff:
            q.popleft()
        return q

    def blocked(self, ip: str, email: str) -> bool:
        with self._lock:
            return len(self._recent((ip, normalise_email(email)))) >= self.attempts

    def failed(self, ip: str, email: str) -> None:
        with self._lock:
            self._recent((ip, normalise_email(email))).append(time.monotonic())

    def succeeded(self, ip: str, email: str) -> None:
        with self._lock:
            self._fails.pop((ip, normalise_email(email)), None)
