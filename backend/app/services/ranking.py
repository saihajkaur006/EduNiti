"""Scores careers and colleges for one student. Plain, explainable maths: no AI.

Every score comes with human-readable reasons, so the student (and an interviewer)
can see exactly why something was ranked high.
"""
import math
import re
from functools import lru_cache

from ..models import Career, District, Institution, Program
from ..schemas import RIASEC, StudentProfile

# Courses open to a Class 12 student from each stream.
STREAM_CAN_STUDY = {
    "science": {"science", "commerce", "arts"},
    "commerce": {"commerce", "arts"},
    "arts": {"arts"},
    "vocational": {"vocational"},
}
CODE_WEIGHTS = (3, 2, 1)  # first letter of a career's code matters most
# AISHE does not say who runs some universities (King George's Medical University, SGPGI):
# a missing value counts halfway, not as private.
OWNERSHIP_SCORE = {"government": 1.0, "government_aided": 0.8, "private": 0.5, "unknown": 0.75}
# The best colleges anywhere in India, for the student's courses: distance is not scored
# (a student may move for a good college); it is only mentioned when the college is close.
COLLEGE_WEIGHTS = {"relevance": 0.45, "quality": 0.40, "cost": 0.10, "ownership": 0.05}
# Which NIRF ranking speaks for a course (Overall and University rankings count for all).
# Short keys are whole words of the course name without dots ("B.Tech" -> "btech"); longer
# keys may appear inside a word ("Agriculture").
RANK_CATEGORY = [("btech", "Engineering"), ("engineering", "Engineering"), ("mbbs", "Medical"),
                 ("bds", "Dental"), ("pharm", "Pharmacy"), ("llb", "Law"), ("agricultur", "Agriculture"),
                 ("bba", "Management"), ("pgdm", "Management"), ("barch", "Architecture"),
                 ("ba", "College"), ("bsc", "College"), ("bcom", "College")]
ALWAYS_COUNTS = {"Overall", "University"}
# Unranked institutions: national institutes and universities still count for something.
UNRANKED_QUALITY = {3: 0.45, 2: 0.25, 1: 0.15, 0: 0.05}
# Degree names that say nothing about the subject. For a career that also lists a
# subject (Software Engineer: Computer; B.Sc), any B.Sc is only a general route.
GENERIC_DEGREES = {"ba", "bsc", "be", "btech", "diploma"}  # B.Com is itself the commerce path
GENERAL_ROUTE = 0.5
# A college linked to the student's best career counts more than one linked to the 8th.
CAREER_RANK_STEP, CAREER_RANK_FLOOR = 0.1, 0.5
ESTIMATED_COURSE = 0.8  # a course guessed from the institution's type counts less than a listed one
TYPE_NAMES = {"R": "practical", "I": "investigative", "A": "artistic", "S": "social",
              "E": "enterprising", "C": "organised"}


def stem(word: str) -> str:
    """Very light plural folding: "computers" -> "computer", "businesses" -> "business"."""
    if len(word) > 4 and word.endswith(("sses", "xes", "ches", "shes")):
        return word[:-2]
    return word[:-1] if len(word) > 3 and word.endswith("s") and not word.endswith("ss") else word


def related(a: str, b: str) -> bool:
    """Same word, or one a longer form of the other: teach ~ teaching, biology ~ biologist."""
    if a == b:
        return True
    short, long_ = sorted((a, b), key=len)
    if len(short) >= 5 and long_.startswith(short):
        return True
    common = 0
    for x, y in zip(a, b):
        if x != y:
            break
        common += 1
    return common >= 6 and common >= 0.75 * len(short)


def words(text: str) -> set[str]:
    return {stem(w) for w in re.findall(r"[a-z]+", text.lower()) if len(w) > 2}


def student_riasec(profile: StudentProfile) -> dict[str, float]:
    """Quiz scores if the student took it; otherwise a rough estimate from aptitude."""
    if profile.riasec:
        return profile.riasec
    a = profile.aptitude
    return {
        "R": a.practical * 10, "I": a.analytical * 10, "A": a.creative * 10,
        "S": a.people * 10, "E": (a.people * 0.6 + a.creative * 0.4) * 10, "C": a.analytical * 8,
    }


# ---------------------------------------------------------------- careers


def career_allowed(career: Career, profile: StudentProfile) -> bool:
    """A Class 12 student can only reach careers their stream allows."""
    if profile.class_level != "12" or not profile.current_stream or not career.streams:
        return True
    return bool(STREAM_CAN_STUDY[profile.current_stream] & set(career.streams))


def score_career(career: Career, profile: StudentProfile, riasec: dict[str, float]) -> tuple[int, list[str]]:
    code = [c for c in career.riasec.upper() if c in RIASEC]
    weights = CODE_WEIGHTS[: len(code)]
    fit = sum(w * riasec[c] for w, c in zip(weights, code)) / (sum(weights) * 100) if code else 0.0
    reasons = []
    strong = [c for c in code[:2] if riasec[c] >= 60]
    if strong:
        reasons.append("Matches your " + " and ".join(TYPE_NAMES[c] for c in strong) + " interests")

    career_words = words(" ".join([career.name, career.description or "", *career.course_keywords]))
    hits = [i for i in profile.interests if any(related(w, cw) for w in words(i) for cw in career_words)]
    bonus = min(0.2, 0.1 * len(hits))
    if hits:
        reasons.append("Linked to your interest in " + ", ".join(hits[:2]))
    if profile.preferred_stream and profile.preferred_stream in (career.streams or []):
        bonus += 0.05
        reasons.append(f"Fits your preferred {profile.preferred_stream} stream")
    return round(min(1.0, fit + bonus) * 100), reasons


def rank_careers(careers: list[Career], profile: StudentProfile) -> list[tuple[Career, int, list[str]]]:
    riasec = student_riasec(profile)
    ranked = [(c, *score_career(c, profile, riasec)) for c in careers if career_allowed(c, profile)]
    ranked.sort(key=lambda item: (-item[1], item[0].name))
    return ranked


# ---------------------------------------------------------------- colleges


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Straight-line distance between two points on Earth."""
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = math.radians(lat2 - lat1), math.radians(lon2 - lon1)
    h = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(h))


@lru_cache(maxsize=50_000)
def _tokens(text: str) -> list[str]:
    """ "B.A. (Hons) Economics" -> ["ba", "hon", "economic"]; dots are dropped so B.Sc. == BSc."""
    return [stem(t) for t in re.findall(r"[a-z0-9]+", text.lower().replace(".", ""))]


def _contains(haystack: list[str], needle: list[str]) -> bool:
    n = len(needle)
    return n > 0 and any(haystack[i:i + n] == needle for i in range(len(haystack) - n + 1))


def course_link(program: Program, career: Career) -> float:
    """How directly a course leads to a career: 1 = the subject itself, 0.5 = a general
    degree route (any B.Sc for a Software Engineer), 0 = unrelated. Whole words only,
    so "Law" does not match "Lawn" and "B.A." does not match "MBA"."""
    return _course_link(program.name, tuple(career.course_keywords))


@lru_cache(maxsize=100_000)
def _course_link(program_name: str, course_keywords: tuple[str, ...]) -> float:
    # Cached: the same few hundred course names are compared with the same careers
    # thousands of times per request.
    name = _tokens(program_name)
    keywords = [_tokens(k) for k in course_keywords]
    has_subject = any(not (len(k) == 1 and k[0] in GENERIC_DEGREES) for k in keywords)
    best = 0.0
    for k in keywords:
        if _contains(name, k):
            generic = len(k) == 1 and k[0] in GENERIC_DEGREES
            best = max(best, GENERAL_ROUTE if generic and has_subject else 1.0)
    return best


def program_matches_career(program: Program, career: Career) -> bool:
    return course_link(program, career) > 0


def course_relevance(programs: list[Program], careers: list[Career]) -> tuple[float, str | None]:
    """Best link between the college's courses and the student's careers (in rank order),
    with the reason to show. 0 means the college teaches nothing that leads to them."""
    best, reason, shown = 0.0, None, ""
    for rank, career in enumerate(careers):
        weight = max(CAREER_RANK_FLOOR, 1 - CAREER_RANK_STEP * rank)
        for p in programs:
            link = course_link(p, career) * (ESTIMATED_COURSE if getattr(p, "estimated", False) else 1.0)
            value = link * weight
            # On a tie, name the simpler course (B.Tech rather than B.Tech + M.Tech).
            if link and (value > best or (value == best and reason and len(p.name) < len(shown))):
                best, shown = value, p.name
                route = "a general route" if course_link(p, career) < 1.0 else "a path"
                reason = f"Offers {p.name}, {route} to {career.name}"
    return best, reason


def rank_quality(inst: Institution, programs: list[Program]) -> tuple[float, str | None]:
    """0..1 from the institution's best NIRF rank in a category that fits its courses.
    Rank 1 gives 1.0, rank 100 about 0.67, rank 201-300 about 0.33."""
    wanted = set(ALWAYS_COUNTS)
    for p in programs:
        name = p.name.lower().replace(".", "")
        words = set(re.findall(r"[a-z]+", name))
        wanted |= {cat for key, cat in RANK_CATEGORY if key in words or (len(key) > 5 and key in name)}
    best = None
    for r in getattr(inst, "rankings", None) or []:
        if r.category in wanted and (best is None or r.rank < best.rank):
            best = r
    if best is None:
        return UNRANKED_QUALITY.get(inst.prominence or 0, 0.05), None
    label = f"#{best.label}" if best.label.isdigit() else best.label
    category = {"College": "Colleges", "University": "Universities"}.get(best.category, best.category)
    return max(0.3, 1 - (best.rank - 1) / 300), f"NIRF {best.year}: {label} in {category}"


def tuition_payable(p: Program, profile: StudentProfile) -> tuple[int, str | None]:
    """Yearly tuition this student would pay, using the waiver the official fee document states
    (IITs and NITs: none for SC/ST or family income under Rs 1 lakh, one third for Rs 1-5 lakh)."""
    fee = p.approx_annual_fee_inr or 0
    if "income_waiver" not in (p.fee_note or ""):
        return fee, None
    if profile.category in ("sc", "st"):
        return 0, "No tuition for SC/ST students here"
    income = profile.family_income_inr
    if income is not None and income < 100_000:
        return 0, "No tuition at your family income"
    if income is not None and income <= 500_000:
        return round(fee / 3), "Two-thirds of tuition waived at your family income"
    return fee, None


def score_college(
    inst: Institution, programs: list[Program], profile: StudentProfile,
    home: District | None, careers: list[Career],
) -> tuple[int, list[str]]:
    reasons: list[str] = []

    # Relevance: does it teach a course leading to one of the student's top careers?
    relevance, why = course_relevance(programs, careers)
    if why:
        reasons.append(why)

    # Quality: the national ranking (NIRF), not where the college is.
    # Judge it by the ranking for the courses that lead to these careers (BHU's Medical or
    # University rank for a future doctor, not its Agriculture rank).
    linked = [p for p in programs if any(course_link(p, c) for c in careers)] or programs
    quality, ranked = rank_quality(inst, linked)
    if ranked:
        reasons.insert(0, ranked)

    # Location is only described, never scored.
    if home and inst.district_id == home.id:
        reasons.append(f"In your district ({home.name})")
    elif inst.state_code == profile.state.upper():
        reasons.append("In your state")

    # Cost: compare known fees, after any waiver the fee document states, with the family's budget.
    payable = [tuition_payable(p, profile) for p in programs if p.approx_annual_fee_inr]
    ownership = OWNERSHIP_SCORE.get(inst.ownership, 0.5)
    cheapest = min(payable, key=lambda x: x[0]) if payable else None
    waiver = cheapest[1] if cheapest else None
    if waiver:
        reasons.append(waiver)
    if profile.max_annual_fee_inr is not None and payable:
        cost = 1.0 if cheapest[0] <= profile.max_annual_fee_inr else 0.0
        reasons.append("Tuition within your fee budget" if cost else "Tuition above your fee budget")
    else:
        cost = ownership  # unknown fees: government colleges are usually cheaper
    if inst.ownership == "government":
        reasons.append("Government college")
    if inst.admits == "women":
        reasons.append("Women-only college")
    elif inst.admits == "men":
        reasons.append("Men-only college")

    total = (COLLEGE_WEIGHTS["relevance"] * relevance + COLLEGE_WEIGHTS["quality"] * quality
             + COLLEGE_WEIGHTS["cost"] * cost + COLLEGE_WEIGHTS["ownership"] * ownership)
    return round(total * 100), reasons
