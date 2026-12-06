"""Forgot password (emailed one-time link) and changing the password while signed in."""
import re
from datetime import timedelta

from app.models import PasswordReset
from app.services import auth
from app.services.auth import COOKIE

PASSWORD = "correct horse battery"
NEW = "a brand new sentence"


def signup(client, email="asha@example.com"):
    return client.post("/auth/signup", json={"name": "Asha", "email": email, "password": PASSWORD})


def emailed_token(client) -> str:
    body = client.app.state.mailer.outbox[-1].get_content()
    return re.search(r"/reset#token=([\w-]+)", body).group(1)


def login(client, password, email="asha@example.com"):
    return client.post("/auth/login", json={"email": email, "password": password})


def test_reset_by_email_works_once_and_signs_out_other_browsers(make_client):
    with make_client() as client:
        signup(client)
        old_cookie = client.cookies.get(COOKIE)
        r = client.post("/auth/forgot", json={"email": "ASHA@example.com"})
        assert r.status_code == 202
        mail = client.app.state.mailer.outbox[-1]
        assert mail["To"] == "asha@example.com" and "Reset your EduNiti password" in mail["Subject"]
        token = emailed_token(client)
        assert token not in r.text  # the token only travels by email

        client.cookies.clear()
        r = client.post("/auth/reset", json={"token": token, "password": NEW})
        assert r.status_code == 200 and r.json()["email"] == "asha@example.com"
        assert client.get("/auth/me").status_code == 200  # signed in by the reset
        assert login(client, PASSWORD).status_code == 401
        assert login(client, NEW).status_code == 200
        # the old browser's sign-in no longer works
        client.cookies.clear()
        client.cookies.set(COOKIE, old_cookie)
        assert client.get("/auth/me").status_code == 401
        # the link works only once
        assert client.post("/auth/reset", json={"token": token, "password": "another password"}).status_code == 400


def test_forgot_does_not_reveal_who_has_an_account(make_client):
    with make_client() as client:
        signup(client)
        known = client.post("/auth/forgot", json={"email": "asha@example.com"})
        unknown = client.post("/auth/forgot", json={"email": "nobody@example.com"})
        assert known.status_code == unknown.status_code == 202
        assert known.json() == unknown.json()
        assert len(client.app.state.mailer.outbox) == 1  # only the real account got an email


def test_reset_links_expire_and_only_the_newest_works(make_client):
    with make_client() as client:
        signup(client)
        client.post("/auth/forgot", json={"email": "asha@example.com"})
        first = emailed_token(client)
        client.post("/auth/forgot", json={"email": "asha@example.com", "lang": "hi"})
        second = emailed_token(client)
        assert "पासवर्ड" in client.app.state.mailer.outbox[-1]["Subject"]  # Hindi email when asked
        assert client.post("/auth/reset", json={"token": first, "password": NEW}).status_code == 400
        # make the newest one expire
        with client.app.state.db.SessionLocal() as s:
            r = s.get(PasswordReset, auth._token_hash(second))
            r.expires_at = auth._now() - timedelta(minutes=1)
            s.commit()
        assert client.post("/auth/reset", json={"token": second, "password": NEW}).status_code == 400
        assert login(client, PASSWORD).status_code == 200  # password unchanged


def test_reset_requests_are_limited_and_checked(make_client):
    with make_client() as client:
        for _ in range(3):
            assert client.post("/auth/forgot", json={"email": "x@example.com"}).status_code == 202
        assert client.post("/auth/forgot", json={"email": "x@example.com"}).status_code == 429
        assert client.post("/auth/reset", json={"token": "not-a-real-token", "password": NEW}).status_code == 400
        assert client.post("/auth/reset", json={"token": "not-a-real-token", "password": "short"}).status_code == 422


def test_change_password_keeps_this_browser_signed_in(make_client):
    with make_client() as client:
        signup(client)
        this = client.cookies.get(COOKIE)
        login(client, PASSWORD)  # a second browser
        other = client.cookies.get(COOKIE)
        client.cookies.clear()
        client.cookies.set(COOKIE, this)
        wrong = client.put("/me/password", json={"current_password": "wrong one", "new_password": NEW})
        assert wrong.status_code == 400
        assert client.put("/me/password", json={"current_password": PASSWORD, "new_password": "short"}).status_code == 422
        r = client.put("/me/password", json={"current_password": PASSWORD, "new_password": NEW})
        assert r.status_code == 204 and r.headers["cache-control"] == "no-store"
        assert client.get("/auth/me").status_code == 200  # this browser stays in
        client.cookies.clear()
        client.cookies.set(COOKIE, other)
        assert client.get("/auth/me").status_code == 401  # the other one is signed out
        assert login(client, NEW).status_code == 200


def test_change_password_needs_sign_in(make_client):
    with make_client() as client:
        assert client.put("/me/password", json={"current_password": PASSWORD, "new_password": NEW}).status_code == 401
