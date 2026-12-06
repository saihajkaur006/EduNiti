"""HTTP endpoints. Try them all at http://127.0.0.1:8000/docs"""
from collections.abc import Iterator
from typing import Annotated, Literal

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, Request, Response
from sqlalchemy import func, select, text
from sqlalchemy.orm import Session

from .llm import LLMError
from .models import Document, Institution, SavedItem, User
from .schemas import (
    CareerOut, ChatRequest, ChatResponse, CollegeOut, ExamOut, QuizAnswers, QuizOut, QuizResult,
    RecommendationResponse, ScholarshipOut, ScholarshipQuery, StateOut, StudentProfile, Category, Gender, Stream,
    LoginIn, SignupIn, UserOut, SavedItemOut, StreamFinderResult, ForgotIn, ResetIn, PasswordChangeIn,
    GoogleIn, AuthConfig,
)
from .services import auth, catalog, quiz
from .services.chat import ChatService
from .services.google import GoogleError, verify_with_google
from .services.recommend import RecommendationService, UnknownState

router = APIRouter()


def get_session(request: Request) -> Iterator[Session]:
    with request.app.state.db.SessionLocal() as session:
        yield session


def get_recommender(request: Request) -> RecommendationService:
    return request.app.state.recommender


def get_chat(request: Request) -> ChatService:
    return request.app.state.chat


DB = Annotated[Session, Depends(get_session)]


def cache_publicly(response: Response) -> None:
    """Reference data rarely changes: the browser may reuse it for 5 minutes."""
    response.headers["Cache-Control"] = "public, max-age=300"


PUBLIC = [Depends(cache_publicly)]


@router.get("/health", tags=["system"])
def health(request: Request, session: DB) -> dict:
    session.execute(text("SELECT 1"))
    total = session.scalar(select(func.count()).select_from(Document))
    embedded = session.scalar(select(func.count()).select_from(Document).where(Document.embedding.is_not(None)))
    embedder = request.app.state.embedder
    return {
        "status": "ok", "database": "ok",
        "ai_providers": request.app.state.llm.describe(),
        "search": {"documents": total, "with_embeddings": embedded,
                   "embedder": f"{embedder.name}/{embedder.model}" if embedder else None},
    }


# ---------------------------------------------------------------- quiz


@router.get("/quiz", dependencies=PUBLIC, response_model=QuizOut, tags=["quiz"])
def get_quiz(request: Request, lang: Literal["en", "hi"] = "en"):
    """The 30-statement interest quiz. Answer each from 1 (strongly disagree) to 5 (strongly agree).
    `lang=hi` gives the statements in Hindi; the question ids and scoring are the same."""
    return quiz.quiz_out(request.app.state.settings.quiz_file, lang)


@router.post("/quiz/score", response_model=QuizResult, tags=["quiz"])
def score_quiz(request: Request, body: QuizAnswers):
    """Score the quiz with plain code (no AI). Pass `scores` to /recommend as `riasec`."""
    try:
        return quiz.score_quiz(request.app.state.settings.quiz_file, body.answers)
    except quiz.QuizError as e:
        raise HTTPException(status_code=422, detail=str(e))


@router.get("/careers", dependencies=PUBLIC, response_model=list[CareerOut], tags=["catalogue"])
def careers(session: DB, stream: Stream | None = None,
            riasec: Annotated[str | None, Query(pattern="^[RIASECriasec]$", description="One letter")] = None):
    return [catalog.career_out(c) for c in catalog.list_careers(session, stream=stream, riasec=riasec)]


# ---------------------------------------------------------------- chat


@router.post("/chat", response_model=ChatResponse, tags=["guidance"])
def chat(body: ChatRequest, session: DB, service: Annotated[ChatService, Depends(get_chat)]):
    """Ask a question; the answer comes only from EduNiti's data, with the sources used.

    Do not type personal details (caste, income, phone number) in the question: it is sent to
    the AI and embedding providers.
    """
    try:
        return service.answer(session, body)
    except LLMError as e:
        raise HTTPException(status_code=503, detail=str(e))


@router.get("/states", dependencies=PUBLIC, response_model=list[StateOut], tags=["catalogue"])
def states(session: DB):
    return catalog.list_states(session)


@router.get("/colleges", dependencies=PUBLIC, response_model=list[CollegeOut], tags=["catalogue"])
def colleges(
    session: DB,
    state: Annotated[str | None, Query(description="State code, e.g. JK")] = None,
    district: str | None = None,
    stream: Stream | None = None,
    level: Literal["certificate", "diploma", "diploma12", "ug", "pg"] | None = None,
    q: Annotated[str | None, Query(description="Part of the college name")] = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
):
    found = catalog.search_colleges(session, state=state, district=district, stream=stream,
                                    level=level, q=q, limit=limit)
    return [catalog.college_out(inst, progs) for inst, progs in found]


@router.get("/scholarships", response_model=list[ScholarshipOut], tags=["catalogue"])
def scholarships(
    session: DB,
    state: Annotated[str | None, Query(description="Your state code; hides schemes for other states")] = None,
    level: Annotated[Literal["class11", "diploma", "ug", "pg"] | None, Query(description="What you will study next")] = None,
    category: Category | None = None,
    gender: Gender | None = None,
    family_income_inr: Annotated[int | None, Query(ge=0)] = None,
    marks_percent: Annotated[float | None, Query(ge=0, le=100)] = None,
):
    found = catalog.match_scholarships(
        session, state=state, levels={level} if level else None, category=category, gender=gender,
        family_income_inr=family_income_inr, marks_percent=marks_percent,
    )
    return [catalog.scholarship_out(s) for s in found]


@router.post("/scholarships/match", response_model=list[ScholarshipOut], tags=["catalogue"])
def match_scholarships(body: ScholarshipQuery, session: DB):
    """Same matching as GET /scholarships, but private details travel in the request body.

    Web addresses are kept in browser history and server logs, so a website should use this one.
    """
    found = catalog.match_scholarships(
        session, state=body.state, levels={body.level} if body.level else None, category=body.category,
        gender=body.gender, family_income_inr=body.family_income_inr, marks_percent=body.marks_percent,
    )
    return [catalog.scholarship_out(s) for s in found]


@router.get("/exams", dependencies=PUBLIC, response_model=list[ExamOut], tags=["catalogue"])
def exams(session: DB, level: Literal["after_10", "after_12"] | None = None, stream: Stream | None = None):
    return [catalog.exam_out(e) for e in catalog.list_exams(session, level=level, stream=stream)]


@router.post("/recommend", response_model=RecommendationResponse, tags=["guidance"])
def recommend(
    profile: StudentProfile,
    session: DB,
    service: Annotated[RecommendationService, Depends(get_recommender)],
):
    """Recommend a stream or course, careers with roadmaps, colleges, scholarships and exams.

    Colleges and exams come only from the database. Category, gender and family income
    are used only to match scholarships and are never sent to the AI.
    """
    try:
        return service.recommend(session, profile)
    except UnknownState as e:
        raise HTTPException(status_code=404, detail=str(e))
    except LLMError as e:
        raise HTTPException(status_code=503, detail=str(e))


# ---------------------------------------------------------------- accounts


def no_store(response: Response) -> None:
    """Account answers are personal: browsers and proxies must never keep a copy (shared computers)."""
    response.headers["Cache-Control"] = "no-store"


PRIVATE = [Depends(no_store)]


def _limiter(request: Request) -> auth.LoginLimiter:
    app = request.app
    if not hasattr(app.state, "login_limiter"):
        s = app.state.settings
        app.state.login_limiter = auth.LoginLimiter(s.login_attempts, s.login_window_minutes)
    return app.state.login_limiter


def _set_cookie(request: Request, response: Response, token: str) -> None:
    s = request.app.state.settings
    response.set_cookie(auth.COOKIE, token, max_age=s.session_days * 86400, httponly=True,
                        secure=s.cookie_secure, samesite="lax", path="/")


def _user_out(user: User) -> UserOut:
    return UserOut(name=user.name, email=user.email, created_at=user.created_at, quiz_result=user.quiz_result,
                   has_password=auth.has_password(user), google=bool(user.google_sub))


def current_user(request: Request, session: DB) -> User:
    """The signed-in student, from the cookie. 401 if not signed in."""
    user = auth.user_for_token(session, request.cookies.get(auth.COOKIE))
    if user is None:
        raise HTTPException(status_code=401, detail="Please log in.", headers={"Cache-Control": "no-store"})
    return user


Me = Annotated[User, Depends(current_user)]


@router.post("/auth/signup", response_model=UserOut, status_code=201, tags=["accounts"], dependencies=PRIVATE)
def signup(body: SignupIn, request: Request, response: Response, session: DB):
    """Create an account and sign in. The password is stored only as a scrypt hash."""
    if auth.find_user(session, body.email):
        raise HTTPException(status_code=409, detail="An account with this email already exists. Log in instead.")
    user = auth.create_user(session, body.name, body.email, body.password)
    token = auth.start_session(session, user, request.app.state.settings.session_days)
    session.commit()
    _set_cookie(request, response, token)
    return _user_out(user)


@router.post("/auth/login", response_model=UserOut, tags=["accounts"], dependencies=PRIVATE)
def login(body: LoginIn, request: Request, response: Response, session: DB):
    ip = request.client.host if request.client else "unknown"
    limiter = _limiter(request)
    if limiter.blocked(ip, body.email):
        raise HTTPException(status_code=429, detail="Too many wrong passwords. Please wait 15 minutes and try again.")
    user = auth.check_login(session, body.email, body.password)
    if user is None:
        limiter.failed(ip, body.email)
        raise HTTPException(status_code=401, detail="That email and password don't match.")
    limiter.succeeded(ip, body.email)
    token = auth.start_session(session, user, request.app.state.settings.session_days)
    session.commit()
    _set_cookie(request, response, token)
    return _user_out(user)


@router.get("/auth/config", response_model=AuthConfig, tags=["accounts"])
def auth_config(request: Request) -> AuthConfig:
    """Which sign-in options the website should show. The client ID is public by design."""
    return AuthConfig(google_client_id=request.app.state.settings.google_client_id or None)


@router.post("/auth/google", response_model=UserOut, tags=["accounts"], dependencies=PRIVATE)
def google_sign_in(body: GoogleIn, request: Request, response: Response, session: DB):
    """Sign in or sign up with Google. The token from Google's button is checked with Google."""
    client_id = request.app.state.settings.google_client_id
    if not client_id:
        raise HTTPException(status_code=404, detail="Google sign-in is not set up on this server.")
    verify = getattr(request.app.state, "google_verifier", verify_with_google)
    try:
        person = verify(body.credential, client_id)
    except GoogleError:
        raise HTTPException(status_code=503, detail="Could not reach Google. Please try again, or log in with your email.")
    if person is None:
        raise HTTPException(status_code=401, detail="Google sign-in did not work. Please try again.")
    user = auth.google_user(session, person["sub"], person["email"], person["name"])
    token = auth.start_session(session, user, request.app.state.settings.session_days)
    session.commit()
    _set_cookie(request, response, token)
    return _user_out(user)


@router.post("/auth/logout", status_code=204, tags=["accounts"], dependencies=PRIVATE)
def logout(request: Request, response: Response, session: DB):
    """Ends this sign-in on the server, not just in the browser."""
    auth.end_session(session, request.cookies.get(auth.COOKIE))
    session.commit()
    response.delete_cookie(auth.COOKIE, path="/")


def _reset_limiter(request: Request) -> auth.LoginLimiter:
    app = request.app
    if not hasattr(app.state, "reset_limiter"):
        app.state.reset_limiter = auth.LoginLimiter(app.state.settings.reset_requests_per_hour, 60)
    return app.state.reset_limiter


@router.post("/auth/forgot", status_code=202, tags=["accounts"], dependencies=PRIVATE)
def forgot_password(body: ForgotIn, request: Request, session: DB, tasks: BackgroundTasks) -> dict:
    """Emails a one-time link to choose a new password. The answer is the same whether or not the
    email has an account, so this cannot be used to find out who is registered."""
    ip = request.client.host if request.client else "unknown"
    limiter = _reset_limiter(request)
    if limiter.blocked(ip, body.email):
        raise HTTPException(status_code=429, detail="Too many reset requests. Please wait an hour and try again.")
    limiter.failed(ip, body.email)  # counts every request, not only failures
    user = auth.find_user(session, body.email)
    if user is not None:
        s = request.app.state.settings
        token = auth.start_reset(session, user, s.reset_minutes)
        session.commit()
        # The token goes after # so it is never sent to a server or kept in its logs.
        link = f"{s.site_url.rstrip('/')}/reset#token={token}"
        subject, text = auth.reset_email(user.name, link, s.reset_minutes, body.lang)
        tasks.add_task(request.app.state.mailer.send, user.email, subject, text)
    return {"detail": "If an account uses this email, we've sent it a link to reset the password."}


@router.post("/auth/reset", response_model=UserOut, tags=["accounts"], dependencies=PRIVATE)
def reset_password(body: ResetIn, request: Request, response: Response, session: DB):
    """Sets a new password from an emailed link, signs out every other browser, and signs in here."""
    user = auth.use_reset(session, body.token)
    if user is None:
        raise HTTPException(status_code=400, detail="This reset link has expired or was already used. Ask for a new one.")
    auth.set_password(session, user, body.password)
    token = auth.start_session(session, user, request.app.state.settings.session_days)
    session.commit()
    _set_cookie(request, response, token)
    return _user_out(user)


@router.put("/me/password", status_code=204, tags=["accounts"], dependencies=PRIVATE)
def change_password(body: PasswordChangeIn, request: Request, user: Me, session: DB):
    """Change the password while signed in (accounts made with Google set their first one without a
    current password). Every other browser is signed out; this one stays in."""
    ip = request.client.host if request.client else "unknown"
    limiter = _limiter(request)
    if limiter.blocked(ip, user.email):
        raise HTTPException(status_code=429, detail="Too many wrong passwords. Please wait 15 minutes and try again.")
    if auth.has_password(user) and not auth.verify_password(body.current_password, user.password_hash):
        limiter.failed(ip, user.email)
        raise HTTPException(status_code=400, detail="Your current password is not right.")
    limiter.succeeded(ip, user.email)
    auth.set_password(session, user, body.new_password, keep_token=request.cookies.get(auth.COOKIE))
    session.commit()


@router.get("/auth/me", response_model=UserOut, tags=["accounts"], dependencies=PRIVATE)
def me(user: Me):
    return _user_out(user)


@router.put("/me/quiz", response_model=UserOut, tags=["accounts"], dependencies=PRIVATE)
def save_quiz(body: QuizResult, user: Me, session: DB):
    """Save the latest Interest Profile result to the account."""
    user.quiz_result = body.model_dump()
    session.commit()
    return _user_out(user)


@router.delete("/me", status_code=204, tags=["accounts"], dependencies=PRIVATE)
def delete_account(user: Me, response: Response, session: DB):
    """Delete the account, its saved result and every sign-in. This cannot be undone."""
    session.delete(user)
    session.commit()
    response.delete_cookie(auth.COOKIE, path="/")


# ---------------------------------------------------------------- saved items

MAX_SAVED_ADVICE = 10  # the oldest is removed when an eleventh is saved


def _saved_out(item: SavedItem, college: Institution | None = None) -> SavedItemOut:
    return SavedItemOut(id=item.id, kind=item.kind, ref=item.ref, title=item.title, data=item.data,
                        college=catalog.college_out(college) if college else None, created_at=item.created_at)


def _find_saved(user: User, kind: str, ref: str) -> SavedItem | None:
    return next((i for i in user.saved if i.kind == kind and i.ref == ref), None)


@router.get("/me/saved", response_model=list[SavedItemOut], tags=["accounts"], dependencies=PRIVATE)
def list_saved(user: Me, session: DB):
    """Everything the student saved: colleges (with their details), advice, Stream Finder result."""
    ids = [i.ref for i in user.saved if i.kind == "college"]
    colleges = {c.id: c for c in session.scalars(
        select(Institution).where(Institution.id.in_(ids)).options(*catalog.COLLEGE_LOAD))} if ids else {}
    return [_saved_out(i, colleges.get(i.ref)) for i in user.saved
            if i.kind != "college" or i.ref in colleges]


@router.put("/me/saved/colleges/{college_id}", response_model=SavedItemOut, tags=["accounts"], dependencies=PRIVATE)
def save_college(college_id: str, user: Me, session: DB):
    """Add a college to the student's favourites (saving it twice changes nothing)."""
    inst = session.scalars(select(Institution).where(Institution.id == college_id)
                           .options(*catalog.COLLEGE_LOAD)).first()
    if inst is None:
        raise HTTPException(status_code=404, detail="Unknown college.")
    item = _find_saved(user, "college", college_id)
    if item is None:
        item = SavedItem(kind="college", ref=college_id, title=inst.name[:200], created_at=auth._now())
        user.saved.append(item)
        session.commit()
    return _saved_out(item, inst)


@router.delete("/me/saved/colleges/{college_id}", status_code=204, tags=["accounts"], dependencies=PRIVATE)
def unsave_college(college_id: str, user: Me, session: DB):
    item = _find_saved(user, "college", college_id)
    if item is not None:
        user.saved.remove(item)
        session.commit()


@router.post("/me/saved/advice", response_model=SavedItemOut, status_code=201, tags=["accounts"],
             dependencies=PRIVATE)
def save_advice(body: RecommendationResponse, user: Me, session: DB):
    """Keep a piece of advice. The student chooses to: its scholarships can reflect private details."""
    advice = sorted((i for i in user.saved if i.kind == "advice"), key=lambda i: i.created_at)
    for old in advice[:max(0, len(advice) - MAX_SAVED_ADVICE + 1)]:
        user.saved.remove(old)
    created = auth._now()
    item = SavedItem(kind="advice", ref=str(int(created.timestamp() * 1000)), title=body.recommended_path[:200],
                     data=body.model_dump(mode="json"), created_at=created)
    user.saved.append(item)
    session.commit()
    return _saved_out(item)


@router.put("/me/saved/stream", response_model=SavedItemOut, tags=["accounts"], dependencies=PRIVATE)
def save_stream(body: StreamFinderResult, user: Me, session: DB):
    """Keep the latest Stream Finder result (replaces the previous one)."""
    item = _find_saved(user, "stream", "latest")
    best = [s for s in body.order if body.pts.get(s) == body.max]
    title = " or ".join(s.title() for s in best)[:200] or "Stream Finder result"
    if item is None:
        item = SavedItem(kind="stream", ref="latest", title=title, data=None, created_at=auth._now())
        user.saved.append(item)
    item.title, item.data, item.created_at = title, body.model_dump(mode="json"), auth._now()
    session.commit()
    return _saved_out(item)


@router.delete("/me/saved/{item_id}", status_code=204, tags=["accounts"], dependencies=PRIVATE)
def delete_saved(item_id: int, user: Me, session: DB):
    """Remove one saved item. Only the student's own items can be removed."""
    item = next((i for i in user.saved if i.id == item_id), None)
    if item is None:
        raise HTTPException(status_code=404, detail="Not found.")
    user.saved.remove(item)
    session.commit()
