"""Saved items: favourite colleges, saved advice and the Stream Finder result."""
from conftest import FakeProvider, ai_answer
from test_auth import signup

STREAM = {"pts": {"science": 7, "commerce": 4, "arts": 2, "vocational": 1},
          "why": [["You enjoy Maths", "science", 3]], "order": ["science", "commerce", "arts", "vocational"],
          "max": 7, "dream": "Engineer", "marks": "80-90", "at": 1764700000000}


def test_saved_items_need_a_sign_in(make_client):
    with make_client() as client:
        assert client.get("/me/saved").status_code == 401
        assert client.put("/me/saved/colleges/srcc").status_code == 401
        assert client.put("/me/saved/stream", json=STREAM).status_code == 401


def test_favourite_colleges(make_client):
    with make_client() as client:
        signup(client)
        first = client.put("/me/saved/colleges/srcc")
        assert first.status_code == 200 and first.headers["cache-control"] == "no-store"
        assert first.json()["college"]["name"] == "Shri Ram College of Commerce"
        assert client.put("/me/saved/colleges/srcc").json()["id"] == first.json()["id"]  # saved once
        assert client.put("/me/saved/colleges/made-up").status_code == 404
        saved = client.get("/me/saved").json()
        assert [(i["kind"], i["ref"]) for i in saved] == [("college", "srcc")]
        assert saved[0]["college"]["programs"]  # full details, ready for a card
        assert client.delete("/me/saved/colleges/srcc").status_code == 204
        assert client.get("/me/saved").json() == []


def test_saved_advice_keeps_the_latest_ten(make_client, profile):
    with make_client([FakeProvider([ai_answer()])]) as client:
        advice = client.post("/recommend", json=profile).json()
        signup(client)
        r = client.post("/me/saved/advice", json=advice)
        assert r.status_code == 201
        assert r.json()["title"] == advice["recommended_path"]
        assert r.json()["data"]["careers"][0]["career_id"] == "chartered-accountant"
        for _ in range(11):
            client.post("/me/saved/advice", json=advice)
        assert len([i for i in client.get("/me/saved").json() if i["kind"] == "advice"]) == 10
        assert client.post("/me/saved/advice", json={"not": "advice"}).status_code == 422


def test_stream_result_is_replaced_not_duplicated(make_client):
    with make_client() as client:
        signup(client)
        assert client.put("/me/saved/stream", json=STREAM).json()["title"] == "Science"
        tie = {**STREAM, "pts": {**STREAM["pts"], "commerce": 7}}
        assert client.put("/me/saved/stream", json=tie).json()["title"] == "Science or Commerce"
        streams = [i for i in client.get("/me/saved").json() if i["kind"] == "stream"]
        assert len(streams) == 1 and streams[0]["data"]["pts"]["commerce"] == 7
        assert client.put("/me/saved/stream", json={**STREAM, "dream": "x" * 500}).status_code == 422


def test_students_can_only_remove_their_own_items(make_client):
    with make_client() as client:
        signup(client, email="one@example.com")
        item = client.put("/me/saved/colleges/srcc").json()
        client.post("/auth/logout")
        signup(client, email="two@example.com")
        assert client.delete(f"/me/saved/{item['id']}").status_code == 404
        client.post("/auth/logout")
        client.post("/auth/login", json={"email": "one@example.com", "password": "correct horse battery"})
        assert len(client.get("/me/saved").json()) == 1
        assert client.delete(f"/me/saved/{item['id']}").status_code == 204


def test_deleting_the_account_deletes_saved_items(make_client):
    from app.models import SavedItem
    with make_client() as client:
        signup(client)
        client.put("/me/saved/colleges/srcc")
        client.put("/me/saved/stream", json=STREAM)
        assert client.delete("/me").status_code == 204
        with client.app.state.db.SessionLocal() as s:
            assert s.query(SavedItem).count() == 0
