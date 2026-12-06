def test_health(make_client):
    with make_client() as client:
        body = client.get("/health").json()
    assert body["status"] == "ok"
    assert body["database"] == "ok"


def test_states_include_sample_states_with_districts(make_client):
    with make_client() as client:
        states = {s["code"]: s for s in client.get("/states").json()}
    assert {"JK", "DL"} <= states.keys()
    assert "Baramulla" in states["JK"]["districts"]


def test_colleges_filter_by_state_and_stream(make_client):
    with make_client() as client:
        found = client.get("/colleges", params={"state": "DL", "stream": "commerce"}).json()
    assert {c["id"] for c in found} == {"srcc", "hindu"}
    for college in found:
        assert all(p["stream"] in ("commerce", "any") for p in college["programs"])


def test_colleges_filter_by_district(make_client):
    with make_client() as client:
        found = client.get("/colleges", params={"state": "JK", "district": "jammu"}).json()
    assert {c["id"] for c in found} == {"gcet-jammu", "gcw-gandhinagar", "gp-jammu"}


def test_scholarships_only_central_and_state_limited_schemes_hidden_elsewhere(make_client):
    with make_client() as client:
        delhi = {s["id"] for s in client.get("/scholarships", params={"state": "DL", "level": "ug"}).json()}
        jk = {s["id"] for s in client.get("/scholarships", params={"state": "JK", "level": "ug"}).json()}
    assert "pmsss" not in delhi  # J&K-only scheme
    assert "pmsss" in jk
    assert "central-sector-scheme" in delhi


def test_scholarships_for_specific_groups_need_a_matching_answer(make_client):
    with make_client() as client:
        unknown = {s["id"] for s in client.get("/scholarships", params={"level": "ug"}).json()}
        girl_sc = {s["id"] for s in client.get(
            "/scholarships", params={"level": "ug", "gender": "female", "category": "sc"}).json()}
    assert "pragati-girls" not in unknown and "post-matric-sc" not in unknown
    assert {"pragati-girls", "post-matric-sc"} <= girl_sc


def test_scholarships_income_limit(make_client):
    with make_client() as client:
        rich = {s["id"] for s in client.get(
            "/scholarships", params={"level": "ug", "family_income_inr": 1_000_000}).json()}
        modest = {s["id"] for s in client.get(
            "/scholarships", params={"level": "ug", "family_income_inr": 300_000}).json()}
    assert "central-sector-scheme" not in rich
    assert "central-sector-scheme" in modest


def test_exams_filter_by_stream(make_client):
    with make_client() as client:
        commerce = {e["id"] for e in client.get("/exams", params={"stream": "commerce"}).json()}
    assert "ca-foundation" in commerce
    assert "jee-main" not in commerce


def test_scholarship_match_takes_private_details_in_the_body(make_client):
    details = {"level": "ug", "gender": "female", "category": "sc", "family_income_inr": 200_000}
    with make_client() as client:
        by_body = client.post("/scholarships/match", json=details)
        by_url = client.get("/scholarships", params=details)
        bad = client.post("/scholarships/match", json={"family_income_inr": -5})
    assert by_body.json() == by_url.json()
    assert "pragati-girls" in {s["id"] for s in by_body.json()}
    assert bad.status_code == 422


def test_only_public_reference_data_is_cacheable(make_client):
    with make_client() as client:
        for path in ("/states", "/colleges", "/exams", "/careers", "/quiz"):
            assert client.get(path).headers["cache-control"] == "public, max-age=300"
        # These can carry or reveal private details.
        assert "cache-control" not in client.get("/scholarships").headers
        assert "cache-control" not in client.post("/scholarships/match", json={}).headers


def test_listing_colleges_needs_few_database_trips(make_client):
    from sqlalchemy import event
    with make_client() as client:
        queries = []
        event.listen(client.app.state.db.engine, "before_cursor_execute", lambda *a: queries.append(a[2]))
        client.get("/states")
        assert len(queries) == 1
        queries.clear()
        client.get("/colleges")
        assert len(queries) == 3  # institutions, then their programs and rankings


def test_checked_rows_name_an_official_source_and_date():
    """Rows marked is_sample=false must say where they were checked, and when."""
    import csv
    from pathlib import Path

    folder = Path(__file__).resolve().parents[1] / "data" / "sample"
    sources = {r["id"]: r for r in csv.DictReader(open(folder / "sources.csv", encoding="utf-8"))}
    checked = 0
    for name in ("scholarships.csv", "exams.csv", "institutions.csv", "careers.csv"):
        for row in csv.DictReader(open(folder / name, encoding="utf-8")):
            if row["is_sample"].strip().lower() == "false":
                checked += 1
                src = sources.get(row["source_id"])
                assert src and src["url"].startswith("https://") and src["last_checked"], (name, row["id"])
    assert checked >= 14  # 6 scholarships + 8 exams, checked 2026-12-02


def test_dropped_database_connections_count_as_disconnects():
    from types import SimpleNamespace

    from app.db import _treat_network_errors_as_disconnects

    class InterfaceError(Exception):  # stands in for pg8000.exceptions.InterfaceError
        pass

    dropped = SimpleNamespace(original_exception=InterfaceError("network error"), is_disconnect=False)
    _treat_network_errors_as_disconnects(dropped)
    assert dropped.is_disconnect
    other = SimpleNamespace(original_exception=ValueError("bad value"), is_disconnect=False)
    _treat_network_errors_as_disconnects(other)
    assert not other.is_disconnect
