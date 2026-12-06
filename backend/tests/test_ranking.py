"""Unit tests for the ranking maths. No database or HTTP needed."""
from app.models import Career, District, Institution, Program
from app.schemas import StudentProfile
from app.services.ranking import haversine_km, rank_careers, score_college

CAREERS = [
    Career(id="se", name="Software Engineer", riasec="IRC", streams=["science"],
           course_keywords=["Computer"], exam_ids=[], description="Builds software."),
    Career(id="ca", name="Chartered Accountant", riasec="CEI", streams=["commerce", "arts", "science"],
           course_keywords=["B.Com"], exam_ids=[], description="Audits accounts and handles tax."),
    Career(id="artist", name="Graphic Designer", riasec="ARE", streams=["arts"],
           course_keywords=["Design"], exam_ids=[], description="Creates visual designs."),
]
JAMMU = District(id="jk-jammu", state_code="JK", name="Jammu", lat=32.73, lon=74.86)
SRINAGAR = District(id="jk-srinagar", state_code="JK", name="Srinagar", lat=34.08, lon=74.80)


def profile(**kw):
    base = {"class_level": "12", "state": "JK"}
    return StudentProfile(**{**base, **kw})


def test_quiz_scores_rank_matching_careers_first():
    investigative = profile(current_stream="science", riasec={"R": 60, "I": 95, "A": 10, "S": 10, "E": 10, "C": 70})
    assert rank_careers(CAREERS, investigative)[0][0].id == "se"
    organised = profile(current_stream="commerce", riasec={"R": 10, "I": 40, "A": 10, "S": 10, "E": 60, "C": 95})
    assert rank_careers(CAREERS, organised)[0][0].id == "ca"


def test_stream_limits_careers_for_class_12():
    arts = profile(current_stream="arts")
    assert {c.id for c, _, _ in rank_careers(CAREERS, arts)} == {"ca", "artist"}
    class10 = profile(class_level="10")
    assert len(rank_careers(CAREERS, class10)) == 3  # not chosen a stream yet


def test_interests_add_a_bonus_and_a_reason():
    plain = profile(current_stream="commerce")
    keen = profile(current_stream="commerce", interests=["tax"])
    plain_score = dict((c.id, s) for c, s, _ in rank_careers(CAREERS, plain))["ca"]
    keen_ranked = {c.id: (s, r) for c, s, r in rank_careers(CAREERS, keen)}
    assert keen_ranked["ca"][0] > plain_score
    assert any("tax" in r for r in keen_ranked["ca"][1])


def test_distance_between_districts():
    km = haversine_km(JAMMU.lat, JAMMU.lon, SRINAGAR.lat, SRINAGAR.lon)
    assert 130 < km < 170  # Jammu to Srinagar is roughly 150 km in a straight line


def _college(district, ownership="government", fee=None, course="B.Com"):
    inst = Institution(id="x", name="Test College", state_code="JK", district_id=district.id,
                       kind="degree_college", ownership=ownership)
    inst.district = district
    prog = Program(name=course, level="ug", stream="commerce", approx_annual_fee_inr=fee)
    return inst, [prog]


def test_location_is_described_but_not_scored():
    student = profile(current_stream="commerce", max_annual_fee_inr=20000)
    near, near_p = _college(JAMMU, fee=10000)
    far, far_p = _college(SRINAGAR, fee=10000)
    near_score, near_reasons = score_college(near, near_p, student, JAMMU, [CAREERS[1]])
    far_score, far_reasons = score_college(far, far_p, student, JAMMU, [CAREERS[1]])
    assert near_score == far_score  # a good college far away is as good as one nearby
    assert "In your district (Jammu)" in near_reasons
    assert "In your state" in far_reasons
    assert not any("km" in r for r in far_reasons)
    assert "Offers B.Com, a path to Chartered Accountant" in near_reasons


def test_nirf_rank_raises_the_score():
    from app.models import Ranking
    student = profile(current_stream="commerce")
    plain, plain_p = _college(SRINAGAR)
    top, top_p = _college(SRINAGAR)
    top.rankings = [Ranking(source="NIRF", year=2025, category="College", rank=3, label="3")]
    plain_score, _ = score_college(plain, plain_p, student, JAMMU, [CAREERS[1]])
    top_score, reasons = score_college(top, top_p, student, JAMMU, [CAREERS[1]])
    assert top_score > plain_score
    assert reasons[0] == "NIRF 2025: #3 in Colleges"


def test_fee_budget_still_counts():
    student = profile(current_stream="commerce", max_annual_fee_inr=20000)
    cheap, cheap_p = _college(JAMMU, fee=10000)
    dear, dear_p = _college(JAMMU, fee=90000)
    cheap_score, cheap_reasons = score_college(cheap, cheap_p, student, JAMMU, [CAREERS[1]])
    dear_score, dear_reasons = score_college(dear, dear_p, student, JAMMU, [CAREERS[1]])
    assert cheap_score > dear_score
    assert "Tuition within your fee budget" in cheap_reasons and "Tuition above your fee budget" in dear_reasons


SE_WITH_DEGREE = Career(id="se2", name="Software Engineer", riasec="IRC", streams=["science"],
                        course_keywords=["Computer", "B.Sc"], exam_ids=[], description="")


def _course(name):
    return Program(name=name, level="ug", stream="science")


def test_subject_course_beats_a_general_degree():
    from app.services.ranking import course_link, course_relevance
    assert course_link(_course("B.E. Computer Engineering"), SE_WITH_DEGREE) == 1.0
    assert course_link(_course("B.Sc. (Hons) Physics"), SE_WITH_DEGREE) == 0.5  # any B.Sc: general route
    assert course_link(_course("B.A. (Hons) History"), SE_WITH_DEGREE) == 0.0
    _, why = course_relevance([_course("B.Sc.")], [SE_WITH_DEGREE])
    assert why == "Offers B.Sc., a general route to Software Engineer"
    # When a degree is all a career lists, it is the path (B.Com for a Chartered Accountant).
    assert course_link(_course("B.Com (Hons)"), CAREERS[1]) == 1.0


def test_keywords_match_whole_words_only():
    from app.services.ranking import course_link
    law = Career(id="law", name="Lawyer", riasec="ESI", streams=[], course_keywords=["Law", "B.A."],
                 exam_ids=[], description="")
    assert course_link(_course("Lawn Management Diploma"), law) == 0.0
    assert course_link(_course("MBA"), law) == 0.0
    assert course_link(_course("LLB (Law)"), law) == 1.0


def test_colleges_for_the_best_career_rank_higher():
    from app.services.ranking import course_relevance
    top, _ = course_relevance([_course("B.Com")], [CAREERS[1], CAREERS[0]])
    lower, _ = course_relevance([_course("B.E. Computer Engineering")], [CAREERS[1], CAREERS[0]])
    assert top > lower > 0


def test_unrelated_college_scores_no_relevance():
    student = profile(current_stream="commerce")
    inst, progs = _college(JAMMU, course="B.A. (Hons) History")
    unrelated, reasons = score_college(inst, progs, student, JAMMU, [CAREERS[1]])
    related, _ = score_college(*_college(JAMMU, course="B.Com"), student, JAMMU, [CAREERS[1]])
    assert related - unrelated == 45  # the full relevance weight
    assert not any(r.startswith("Offers") for r in reasons)


def test_plural_interests_match():
    keen = profile(current_stream="science", interests=["computers"])
    ranked = {c.id: r for c, _, r in rank_careers(CAREERS, keen)}
    assert any("computers" in r for r in ranked["se"])


def test_interest_words_match_their_longer_forms():
    from app.services.ranking import related
    assert related("teach", "teaching") and related("biology", "biologist") and related("business", "businessman")
    assert not related("law", "lawn") and not related("art", "article")  # short words must match exactly


def test_the_rank_shown_fits_the_career_not_another_course():
    from app.models import Ranking
    doctor = Career(id="doctor", name="Doctor (MBBS)", riasec="ISR", streams=["science"],
                    course_keywords=["M.B.B.S"], exam_ids=[], description="Treats patients.")
    uni = Institution(id="u-1", name="A University", state_code="UP", kind="university", ownership="government",
                      admits="all", prominence=3, is_sample=False)
    progs = [Program(name="M.B.B.S. General Medicine", level="ug", stream="science", duration_years=5.5),
             Program(name="B.Agri. (Bachelor of Agriculture)", level="ug", stream="science", duration_years=4)]
    uni.rankings = [Ranking(source="NIRF", year=2025, category="Agriculture", rank=4, label="4"),
                    Ranking(source="NIRF", year=2025, category="University", rank=6, label="6")]
    _, reasons = score_college(uni, progs, profile(current_stream="science", state="UP"), None, [doctor])
    assert reasons[0] == "NIRF 2025: #6 in Universities"  # not its Agriculture rank
