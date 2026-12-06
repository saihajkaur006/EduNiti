"""Accounts: sign up, log in, log out, the saved quiz result, and the guards around them."""
from app.services.auth import COOKIE, hash_password, verify_password

PASSWORD = "correct horse battery"
QUIZ = {
    "scores": {"R": 25.0, "I": 100.0, "A": 25.0, "S": 25.0, "E": 25.0, "C": 100.0}, "top_code": "ICR",
    "top_types": [{"code": "I", "name": "Investigative", "description": "A curious thinker.", "score": 100.0}],
    "aptitude": {"analytical": 10, "creative": 3, "people": 3, "practical": 3},
    "suggested_streams": ["science", "commerce"], "answered": 30,
}


def signup(client, email="Asha@Example.com", password=PASSWORD, name="  Asha   Devi "):
    return client.post("/auth/signup", json={"name": name, "email": email, "password": password})


def test_passwords_are_hashed_with_salt():
    a, b = hash_password(PASSWORD), hash_password(PASSWORD)
    assert a != b and PASSWORD not in a  # a new salt each time, never the password itself
    assert a.startswith("scrypt$")
    assert verify_password(PASSWORD, a)
    assert not verify_password("wrong password", a)
    assert not verify_password(PASSWORD, "garbage")


def test_signup_signs_in_with_a_safe_cookie(make_client):
    with make_client() as client:
        r = signup(client)
        assert r.status_code == 201
        assert r.json()["email"] == "asha@example.com"  # stored in lower case
        assert r.json()["name"] == "Asha Devi"
        cookie = r.headers["set-cookie"]
        assert f"{COOKIE}=" in cookie and "HttpOnly" in cookie and "SameSite=lax" in cookie
        assert PASSWORD not in r.text and "password_hash" not in r.text and "scrypt" not in r.text
        assert client.get("/auth/me").json()["email"] == "asha@example.com"


def test_signup_checks_input_and_duplicates(make_client):
    with make_client() as client:
        assert signup(client, password="short").status_code == 422
        assert signup(client, email="not-an-email").status_code == 422
        assert signup(client, name="   ").status_code == 422
        assert signup(client).status_code == 201
        client.cookies.clear()
        r = signup(client, email="ASHA@example.com")
        assert r.status_code == 409 and "already exists" in r.json()["detail"]


def test_login_and_logout(make_client):
    with make_client() as client:
        signup(client)
        client.post("/auth/logout")
        assert client.get("/auth/me").status_code == 401
        assert client.post("/auth/login", json={"email": "asha@example.com", "password": "nope"}).status_code == 401
        r = client.post("/auth/login", json={"email": " ASHA@example.com ", "password": PASSWORD})
        assert r.status_code == 200 and r.json()["name"] == "Asha Devi"
        assert client.get("/auth/me").status_code == 200


def test_logout_ends_the_session_on_the_server(make_client):
    with make_client() as client:
        signup(client)
        token = client.cookies.get(COOKIE)
        client.post("/auth/logout")
        client.cookies.set(COOKIE, token)  # an old copy of the cookie must not work any more
        assert client.get("/auth/me").status_code == 401


def test_unknown_email_and_wrong_password_look_the_same(make_client):
    with make_client() as client:
        signup(client)
        client.cookies.clear()
        a = client.post("/auth/login", json={"email": "nobody@example.com", "password": PASSWORD})
        b = client.post("/auth/login", json={"email": "asha@example.com", "password": "wrong password"})
        assert a.status_code == b.status_code == 401
        assert a.json() == b.json()


def test_too_many_wrong_passwords_are_refused(make_client):
    with make_client() as client:
        signup(client)
        client.cookies.clear()
        for _ in range(8):
            assert client.post("/auth/login", json={"email": "asha@example.com", "password": "guess"}).status_code == 401
        r = client.post("/auth/login", json={"email": "asha@example.com", "password": PASSWORD})
        assert r.status_code == 429  # even the right password waits until the window passes


def test_quiz_result_is_saved_to_the_account(make_client):
    with make_client() as client:
        assert client.put("/me/quiz", json=QUIZ).status_code == 401
        signup(client)
        assert client.put("/me/quiz", json=QUIZ).json()["quiz_result"]["top_code"] == "ICR"
        client.post("/auth/logout")
        client.post("/auth/login", json={"email": "asha@example.com", "password": PASSWORD})
        assert client.get("/auth/me").json()["quiz_result"]["top_code"] == "ICR"
        assert client.put("/me/quiz", json={"top_code": "ICR"}).status_code == 422


def test_delete_account(make_client):
    with make_client() as client:
        signup(client)
        assert client.delete("/me").status_code == 204
        assert client.get("/auth/me").status_code == 401
        client.cookies.clear()
        assert client.post("/auth/login", json={"email": "asha@example.com", "password": PASSWORD}).status_code == 401
        assert signup(client).status_code == 201  # the email is free again


def test_account_answers_are_never_cached(make_client):
    with make_client() as client:
        assert client.get("/auth/me").headers["cache-control"] == "no-store"  # also the "please log in" answer
        assert signup(client).headers["cache-control"] == "no-store"
        assert client.get("/auth/me").headers["cache-control"] == "no-store"
        assert client.put("/me/quiz", json=QUIZ).headers["cache-control"] == "no-store"
