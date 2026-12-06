"""Sign in with Google: token checks, new accounts, linking to an email account, and the guards."""
import time

from app.config import Settings
from app.llm import LLMClient
from app.main import create_app
from app.services.google import GoogleError, check_claims
from fastapi.testclient import TestClient

CLIENT_ID = "123-abc.apps.googleusercontent.com"
PERSON = {"sub": "1098765", "email": "asha@example.com", "name": "Asha Devi"}


def claims(**over):
    c = {"aud": CLIENT_ID, "iss": "https://accounts.google.com", "sub": "1098765", "email": "Asha@Example.com",
         "email_verified": "true", "name": "Asha  Devi", "exp": str(int(time.time()) + 600)}
    c.update(over)
    return c


def test_token_claims_are_checked():
    assert check_claims(claims(), CLIENT_ID) == {"sub": "1098765", "email": "asha@example.com", "name": "Asha Devi"}
    assert check_claims(claims(aud="someone-else"), CLIENT_ID) is None
    assert check_claims(claims(iss="evil.example.com"), CLIENT_ID) is None
    assert check_claims(claims(email_verified="false"), CLIENT_ID) is None
    assert check_claims(claims(exp="1"), CLIENT_ID) is None
    assert check_claims(claims(exp="soon"), CLIENT_ID) is None


def google_client(verifier, client_id=CLIENT_ID):
    settings = Settings(_env_file=None, database_url="sqlite://", auto_seed=True, llm_providers="",
                        google_client_id=client_id)
    app = create_app(settings, llm=LLMClient([], max_attempts=1), embedder=None)
    app.state.google_verifier = verifier
    return TestClient(app)


def test_new_google_account_has_no_password_until_set():
    with google_client(lambda token, cid: PERSON if token == "good-token-from-google" else None) as client:
        assert client.get("/auth/config").json() == {"google_client_id": CLIENT_ID}
        assert client.post("/auth/google", json={"credential": "bad-token-from-google"}).status_code == 401
        r = client.post("/auth/google", json={"credential": "good-token-from-google"})
        assert r.status_code == 200 and r.json()["google"] is True and r.json()["has_password"] is False
        assert client.get("/auth/me").json()["email"] == "asha@example.com"
        # no password works for it
        assert client.post("/auth/login", json={"email": "asha@example.com", "password": "none"}).status_code == 401
        # it can set a first password without a current one
        assert client.put("/me/password", json={"current_password": "", "new_password": "my new sentence"}).status_code == 204
        assert client.get("/auth/me").json()["has_password"] is True
        assert client.post("/auth/login", json={"email": "asha@example.com", "password": "my new sentence"}).status_code == 200
        # signing in with Google again finds the same account
        assert client.post("/auth/google", json={"credential": "good-token-from-google"}).json()["has_password"] is True


def test_google_links_to_an_existing_email_account():
    with google_client(lambda token, cid: PERSON) as client:
        client.post("/auth/signup", json={"name": "Asha", "email": "asha@example.com", "password": "correct horse battery"})
        client.cookies.clear()
        r = client.post("/auth/google", json={"credential": "good-token-from-google"})
        assert r.json()["name"] == "Asha" and r.json()["google"] and r.json()["has_password"]
        # the email password still works, and changing it still needs the current one
        assert client.put("/me/password", json={"current_password": "", "new_password": "another sentence"}).status_code == 400


def test_google_is_off_without_a_client_id_and_handles_outages():
    def down(token, cid):
        raise GoogleError
    with google_client(down, client_id="") as client:
        assert client.get("/auth/config").json() == {"google_client_id": None}
        assert client.post("/auth/google", json={"credential": "good-token-from-google"}).status_code == 404
    with google_client(down) as client:
        assert client.post("/auth/google", json={"credential": "good-token-from-google"}).status_code == 503
