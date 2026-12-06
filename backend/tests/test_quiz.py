def all_answers(client, value=3, overrides=None):
    questions = client.get("/quiz").json()["questions"]
    answers = {q["id"]: value for q in questions}
    answers.update(overrides or {})
    return answers


def test_quiz_has_30_questions_and_hides_their_type(make_client):
    with make_client() as client:
        quiz = client.get("/quiz").json()
    assert len(quiz["questions"]) == 30
    assert len({q["id"] for q in quiz["questions"]}) == 30
    assert all(set(q) == {"id", "text"} for q in quiz["questions"])
    assert quiz["scale"]["5"] == "Strongly agree"


def test_scoring_finds_the_strongest_type(make_client):
    # q01, q07, q13, q19, q25 are the Realistic statements
    realistic = {q: 5 for q in ("q01", "q07", "q13", "q19", "q25")}
    with make_client() as client:
        result = client.post("/quiz/score", json={"answers": all_answers(client, 3, realistic)}).json()
    assert result["scores"]["R"] == 100
    assert result["scores"]["I"] == 50
    assert result["top_code"][0] == "R"
    assert result["top_types"][0]["name"] == "Realistic"
    assert result["aptitude"]["practical"] == 10
    assert result["suggested_streams"][0] == "vocational"


def test_all_disagree_gives_zero(make_client):
    with make_client() as client:
        result = client.post("/quiz/score", json={"answers": all_answers(client, 1)}).json()
    assert set(result["scores"].values()) == {0}


def test_quiz_errors(make_client):
    with make_client() as client:
        answers = all_answers(client)
        too_few = dict(list(answers.items())[:10])
        assert client.post("/quiz/score", json={"answers": too_few}).status_code == 422
        assert client.post("/quiz/score", json={"answers": {**answers, "q99": 3}}).status_code == 422
        assert client.post("/quiz/score", json={"answers": {**answers, "q01": 6}}).status_code == 422


def test_quiz_scores_can_be_passed_to_recommend(make_client):
    """The quiz result's scores fit straight into the profile's riasec field."""
    from app.schemas import StudentProfile
    with make_client() as client:
        scores = client.post("/quiz/score", json={"answers": all_answers(client, 4)}).json()["scores"]
    p = StudentProfile(class_level="10", state="JK", riasec=scores)
    assert p.aptitude.analytical == 8  # filled from the quiz automatically


def test_quiz_in_hindi_keeps_the_same_questions(make_client):
    with make_client() as client:
        en = client.get("/quiz").json()
        hi = client.get("/quiz", params={"lang": "hi"}).json()
    assert [q["id"] for q in hi["questions"]] == [q["id"] for q in en["questions"]]
    assert all(any("ऀ" <= ch <= "ॿ" for ch in q["text"]) for q in hi["questions"])
    assert hi["scale"]["5"] == "पूरी तरह सहमत" and en["scale"]["5"] == "Strongly agree"
