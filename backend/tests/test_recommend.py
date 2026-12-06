import json

from conftest import FakeProvider, ai_answer


def facts_from_prompt(provider: FakeProvider) -> dict:
    user = provider.calls[0][-1]["content"]
    return json.loads(user.split("FACTS:\n", 1)[1].split("\n\nAnswer format", 1)[0])


def test_recommend_returns_checked_answer(make_client, profile):
    provider = FakeProvider([ai_answer()])
    with make_client([provider]) as client:
        resp = client.post("/recommend", json=profile)
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert body["mode"] == "class12"
    assert body["state_name"] == "Jammu and Kashmir"
    assert [c["career_id"] for c in body["careers"]] == ["chartered-accountant", "financial-analyst"]
    assert body["careers"][0]["name"] == "Chartered Accountant"  # name comes from our database
    assert 0 <= body["careers"][0]["match_score"] <= 100
    ids = [c["id"] for c in body["colleges"]]
    assert "gdc-baramulla" in ids  # the AI's pick
    assert len(ids) == len(set(ids)) >= 3  # then the best other matches, never just one
    # AI's exam + the career's own exam from the database
    assert [e["id"] for e in body["exams"]] == ["cuet-ug", "ca-foundation"]
    assert body["meta"] == {"provider": "fake", "model": "fake-model", "attempts": 1,
                            "cached": False, "dropped_ids": []}


def test_colleges_come_with_a_score_and_reasons(make_client, profile):
    provider = FakeProvider([ai_answer(college_ids=["gdc-baramulla", "gcw-gandhinagar"])])
    with make_client([provider]) as client:
        body = client.post("/recommend", json=profile).json()
    by_id = {c["id"]: c for c in body["colleges"]}
    home, other = by_id["gdc-baramulla"], by_id["gcw-gandhinagar"]
    assert 0 < home["match"]["score"] <= 100
    assert "In your district (Baramulla)" in home["match"]["reasons"]
    assert "In your state" in other["match"]["reasons"]
    assert any("a path to Chartered Accountant" in r for r in home["match"]["reasons"])

def test_made_up_colleges_and_exams_are_removed(make_client, profile):
    provider = FakeProvider([ai_answer(college_ids=["gdc-baramulla", "star-college-of-engineering"],
                                       exam_ids=["cuet-ug", "imaginary-exam"])])
    with make_client([provider]) as client:
        body = client.post("/recommend", json=profile).json()
    ids = [c["id"] for c in body["colleges"]]
    assert "gdc-baramulla" in ids and "star-college-of-engineering" not in ids
    assert body["careers"][0]["exam_ids"] == ["cuet-ug", "ca-foundation"]
    assert set(body["meta"]["dropped_ids"]) == {"star-college-of-engineering", "imaginary-exam"}


def test_unknown_career_is_retried_with_the_problem_explained(make_client, profile):
    bad = ai_answer(career_ids=["astronaut", "chartered-accountant"])
    provider = FakeProvider([bad, ai_answer()])
    with make_client([provider]) as client:
        body = client.post("/recommend", json=profile).json()
    assert body["meta"]["attempts"] == 2
    assert "astronaut" in provider.calls[1][-1]["content"]  # the AI was told which id was wrong


def test_ai_only_sees_options_the_student_can_take(make_client, profile):
    provider = FakeProvider([ai_answer()])
    with make_client([provider]) as client:
        client.post("/recommend", json=profile)
    facts = facts_from_prompt(provider)
    college_names = [c["name"] for c in facts["colleges"]]
    assert "Government Degree College Baramulla" in college_names
    assert "Shri Ram College of Commerce" in college_names  # good colleges anywhere in India
    assert not any("Engineering" in n for n in college_names)  # engineering needs science
    assert "jee-main" not in [e["id"] for e in facts["exams"]]  # science-only exam
    assert "software-engineer" not in [c["id"] for c in facts["careers"]]  # science-only career
    assert len(facts["careers"]) <= 8


def test_sensitive_fields_never_reach_the_ai(make_client, profile):
    profile.update(category="sc", gender="female", family_income_inr=123457, max_annual_fee_inr=98765)
    provider = FakeProvider([ai_answer()])
    with make_client([provider]) as client:
        body = client.post("/recommend", json=profile).json()
    prompt = provider.prompt_text()
    for secret in ('"category"', '"gender"', "family_income", "123457", "98765", "max_annual_fee",
                   "Scheduled Caste", "Pragati"):
        assert secret not in prompt
    # ...but they are still used to match scholarships.
    assert {"post-matric-sc", "pragati-girls"} <= {s["id"] for s in body["scholarships"]}


def test_quiz_scores_drive_career_ranking(make_client):
    student = {"class_level": "10", "state": "JK", "district": "Jammu",
               "riasec": {"R": 95, "I": 40, "A": 30, "S": 20, "E": 25, "C": 70}}
    provider = FakeProvider([ai_answer(career_ids=["electrical-technician", "mechanical-draughtsman"],
                                       college_ids=["gp-jammu"], exam_ids=[])])
    with make_client([provider]) as client:
        body = client.post("/recommend", json=student).json()
    facts = facts_from_prompt(provider)
    assert facts["careers"][0]["riasec"].startswith("R")
    assert '"riasec"' in provider.prompt_text()  # quiz scores are not private
    assert body["mode"] == "class10"
    assert [c["id"] for c in body["colleges"]] == ["gp-jammu"]
    assert all(p["level"] == "diploma" for p in body["colleges"][0]["programs"])


def test_falls_back_to_best_ranked_colleges_when_ai_picks_none(make_client, profile):
    provider = FakeProvider([ai_answer(college_ids=[])])
    with make_client([provider]) as client:
        body = client.post("/recommend", json=profile).json()
    scores = [c["match"]["score"] for c in body["colleges"]]
    assert scores and scores == sorted(scores, reverse=True)


def test_identical_requests_are_answered_from_cache(make_client, profile):
    provider = FakeProvider([ai_answer()])
    with make_client([provider]) as client:
        first = client.post("/recommend", json=profile).json()
        second = client.post("/recommend", json=profile).json()
    assert len(provider.calls) == 1
    assert first["meta"]["cached"] is False and second["meta"]["cached"] is True


def test_unknown_state_is_404(make_client, profile):
    profile["state"] = "XX"
    with make_client([FakeProvider([])]) as client:
        assert client.post("/recommend", json=profile).status_code == 404


def test_no_ai_configured_is_503(make_client, profile):
    with make_client([]) as client:
        resp = client.post("/recommend", json=profile)
    assert resp.status_code == 503
    assert "No AI provider is configured" in resp.json()["detail"]


def test_invalid_input_rejected(make_client, profile):
    with make_client([]) as client:
        assert client.post("/recommend", json={**profile, "marks": {"Maths": 140}}).status_code == 422
        assert client.post("/recommend", json={**profile, "riasec": {"R": 50}}).status_code == 422


def test_women_only_college_is_not_offered_to_male_students(make_client, profile):
    profile.update(gender="male")
    provider = FakeProvider([ai_answer(college_ids=["gdc-baramulla", "gcw-gandhinagar"])])
    with make_client([provider]) as client:
        body = client.post("/recommend", json=profile).json()
    assert "gcw-gandhinagar" not in {c["id"] for c in facts_from_prompt(provider)["colleges"]}
    assert "gcw-gandhinagar" not in {c["id"] for c in body["colleges"]}
    assert "gcw-gandhinagar" in body["meta"]["dropped_ids"]


def test_women_only_college_is_offered_and_labelled_for_others(make_client, profile):
    for gender in ("female", None):
        profile.update(gender=gender)
        provider = FakeProvider([ai_answer(college_ids=["gdc-baramulla", "gcw-gandhinagar"])])
        with make_client([provider]) as client:
            body = client.post("/recommend", json=profile).json()
        college = next(c for c in body["colleges"] if c["id"] == "gcw-gandhinagar")
        assert college["admits"] == "women"
        assert "Women-only college" in college["match"]["reasons"]
        assert next(c for c in body["colleges"] if c["id"] == "gdc-baramulla")["admits"] == "all"


def test_colleges_with_no_related_course_are_not_offered(make_client, profile):
    # A science student (who may study engineering) whose interests point to people and
    # creative careers: the engineering college teaches nothing that leads to them.
    profile.update(district="Jammu", current_stream="science", interests=[],
                   aptitude={"analytical": 0, "creative": 10, "people": 10, "practical": 0})
    provider = FakeProvider([ai_answer(college_ids=["gcet-jammu"], career_ids=("teacher", "content-writer"))])
    with make_client([provider]) as client:
        body = client.post("/recommend", json=profile).json()
    facts = facts_from_prompt(provider)
    assert not {"software-engineer", "civil-engineer", "mechanical-engineer"} & {c["id"] for c in facts["careers"]}
    offered = {c["id"] for c in facts["colleges"]}
    assert offered and "gcet-jammu" not in offered
    assert "gcet-jammu" in body["meta"]["dropped_ids"]


def test_a_college_in_the_home_district_is_kept_when_the_ai_leaves_it_out(make_client, profile):
    provider = FakeProvider([ai_answer(college_ids=["gcw-gandhinagar"])])
    with make_client([provider]) as client:
        body = client.post("/recommend", json=profile).json()
    ids = [c["id"] for c in body["colleges"]]
    assert "gcw-gandhinagar" in ids and "gdc-baramulla" in ids
