"""Convert the AISHE institution directory into EduNiti's CSV format.

AISHE (All India Survey on Higher Education, Ministry of Education) lists every university,
college and standalone institution in India, government and private. Its exports give the
name, state, district, type and management, but NOT the courses or fees. So courses here are
*estimated* from the institution's type and name (an engineering college offers B.Tech, a
polytechnic offers engineering diplomas) and every such course is marked estimated=true.

Source: https://dashboard.aishe.gov.in/hedirectory/  (Open Government Licence - India)

Run once after downloading the three Excel exports into data/aishe/:
    pip install openpyxl
    python -m app.aishe data/aishe data/india
"""
import csv
import html
import gzip
import re
import sys
from pathlib import Path

STATE_CODES = {
    "Andaman and Nicobar Islands": "AN", "Andhra Pradesh": "AP", "Arunachal Pradesh": "AR", "Assam": "AS",
    "Bihar": "BR", "Chandigarh": "CH", "Chhattisgarh": "CG", "Delhi": "DL", "Goa": "GA", "Gujarat": "GJ",
    "Haryana": "HR", "Himachal Pradesh": "HP", "Jammu and Kashmir": "JK", "Jharkhand": "JH", "Karnataka": "KA",
    "Kerala": "KL", "Ladakh": "LA", "Lakshadweep": "LD", "Madhya Pradesh": "MP", "Maharashtra": "MH",
    "Manipur": "MN", "Meghalaya": "ML", "Mizoram": "MZ", "Nagaland": "NL", "Odisha": "OD", "Puducherry": "PY",
    "Punjab": "PB", "Rajasthan": "RJ", "Sikkim": "SK", "Tamil Nadu": "TN", "Telangana": "TS",
    "The Dadra and Nagar Haveli and Daman and Diu": "DH", "Tripura": "TR", "Uttar Pradesh": "UP",
    "Uttarakhand": "UK", "West Bengal": "WB",
}
STATE_NAMES = {"The Dadra and Nagar Haveli and Daman and Diu": "Dadra and Nagar Haveli and Daman and Diu"}
DELHI_DIRECTIONS = {"Central", "East", "North", "North East", "North West", "South", "South East",
                    "South West", "West"}

OWNERSHIP = {
    "State Government": "government", "Central Government": "government", "Local Body": "government",
    "University": "government", "Private Aided (Government Aided)": "government_aided",
    "Private Un-Aided": "private",
}
UNIVERSITY_OWNERSHIP = {
    "Central University": "government", "State Public University": "government",
    "Institute of National Importance": "government", "Institute under State Legislature Act": "government",
    "Deemed University-Government": "government", "Deemed University-Government Aided": "government_aided",
    "State Private University": "private", "Deemed University-Private": "private",
}

# Words kept in capitals when tidying ALL-CAPS names.
ACRONYMS = {"IIT", "IIIT", "NIT", "IIM", "IISER", "AIIMS", "ITI", "DAV", "SD", "KLE", "PES", "RV", "SRM", "VIT",
            "BMS", "MS", "BBA", "BCA", "MBA", "MCA", "NIFT", "BHU", "JNU", "AMU", "IGNOU", "PG", "UG", "SRI", "BN",
            "JSS", "KJ", "GH", "RNS", "MES", "SNDT", "LBS", "MGM", "DY", "MIT", "ICFAI", "NMIMS", "SVKM", "IES", "IPS",
            "GNM", "ANM", "BAMS", "BHMS", "BDS", "MBBS", "LLB", "II", "III", "IV", "VI", "VII", "VIII", "IX", "XI",
            "XII", "NSS", "NCC", "BSC", "BCOM", "BA", "BED", "DED"}
SMALL_WORDS = {"of", "and", "for", "the", "in", "at", "on", "to", "by", "&"}

GENERAL = [("B.A.", "ug", "arts", 3), ("B.Sc.", "ug", "science", 3), ("B.Com", "ug", "commerce", 3)]
ENGINEERING = [("B.Tech Computer Science and Engineering", "ug", "science", 4),
               ("B.Tech Civil Engineering", "ug", "science", 4),
               ("B.Tech Mechanical Engineering", "ug", "science", 4),
               ("B.Tech Electrical Engineering", "ug", "science", 4)]
POLYTECHNIC = [("Diploma in Computer Engineering", "diploma", "any", 3),
               ("Diploma in Civil Engineering", "diploma", "any", 3),
               ("Diploma in Mechanical Engineering", "diploma", "any", 3),
               ("Diploma in Electrical Engineering", "diploma", "any", 3)]
COURSES = {
    "engineering_college": ENGINEERING,
    "medical_college": [("MBBS", "ug", "science", 5.5)],
    "dental_college": [("BDS (Dental Surgery)", "ug", "science", 5)],
    "ayush_college": [("BAMS / BHMS (Ayurveda or Homoeopathy)", "ug", "science", 5.5)],
    "nursing_college": [("B.Sc. Nursing", "ug", "science", 4)],
    "pharmacy_college": [("B.Pharm (Pharmacy)", "ug", "science", 4)],
    "law_college": [("B.A. LLB (Law)", "ug", "any", 5)],
    "education_college": [("B.Ed (Teacher Education)", "pg", "any", 2)],
    "management_college": [("BBA (Business Administration)", "ug", "any", 3)],
    "agriculture_college": [("B.Sc. Agriculture", "ug", "science", 4)],
    "hotel_college": [("B.Sc. Hospitality and Hotel Administration", "ug", "any", 3)],
    "design_college": [("B.Des (Design)", "ug", "any", 4)],
    "polytechnic": POLYTECHNIC,
    # "diploma12": diplomas that need Class 12 first (nursing, pharmacy, teaching, lab work).
    "nursing_school": [("GNM Nursing Diploma", "diploma12", "any", 3)],
    "teacher_training": [("D.El.Ed (Diploma in Elementary Education)", "diploma12", "any", 2)],
    "paramedical": [("Diploma in Medical Laboratory Technology", "diploma12", "science", 2)],
    "pharmacy_school": [("D.Pharm (Diploma in Pharmacy)", "diploma12", "science", 2)],
    "pgdm_institute": [("PGDM (Management)", "pg", "any", 2)],
    "other": [],
}
STANDALONE_KIND = {
    "Technical/Polytechnic": "polytechnic", "Nursing (Diploma) Institute": "nursing_school",
    "Ayurvedic Nursing (Diploma) Institution": "nursing_school", "Teacher Training Institute": "teacher_training",
    "Paramedical Institute": "paramedical", "PGDM Institute": "pgdm_institute",
    "Pharmacy Institution": "pharmacy_school", "Hotel Management and Catering Institute": "hotel_college",
}
# Checked in this order; the first match decides the kind.
NAME_RULES = [
    ("dental_college", r"\bdental\b"),
    ("ayush_college", r"ayurved|homoeo|homeo|\bunani\b|\bsiddha\b"),
    ("nursing_college", r"nursing"),
    ("medical_college", r"(?<!para)medical|\bmbbs\b|\baiims\b"),
    ("pharmacy_college", r"pharma"),
    ("polytechnic", r"polytechnic"),
    ("engineering_college", r"engineering|technolog|technical|institute of technology"),
    ("law_college", r"\blaw\b|\blegal\b|\bllb\b"),
    ("agriculture_college", r"agricultur|horticultur|veterinary|fisher"),
    ("hotel_college", r"\bhotel\b|hospitality|catering"),
    ("design_college", r"\bdesign\b|fashion|\bnift\b"),
    ("education_college", r"college of education|education college|teacher|\bb\.?\s?ed\b|\bd\.?\s?el\.?\s?ed\b|shikshak"),
    ("pgdm_institute", r"indian institute of management\b"),  # IIMs: mainly postgraduate
    ("management_college", r"management|business school|\bbba\b"),
]
WOMEN = re.compile(r"women|\bgirls?\b|mahila|kanya|ladies|\bstree\b|\bfemale\b|\bvanita\b", re.I)
MEN = re.compile(r"\bboys\b", re.I)
# Well-known women's colleges whose names do not say so (state code when the name is common).
WOMEN_ONLY = [
    (r"^miranda house", None), (r"^gargi college", None), (r"^kamala nehru college", "DL"),
    (r"^lady irwin college", None), (r"^jesus (and|&) mary college", "DL"), (r"^daulat ram college", None),
    (r"^maitreyi college", None), (r"^kalindi college", None), (r"^lakshmibai college", None),
    (r"^mata sundri college", None), (r"^bharati college", "DL"), (r"^aditi mahavidyalaya", None),
    (r"^bhagini nivedita college", None), (r"^vivekananda college", "DL"), (r"^isabella thoburn", None),
    (r"^ethiraj college", None), (r"^stella maris college", None), (r"^sophia college", "MH"),
    (r"^bethune college", None), (r"^lady doak college", None), (r"^loreto college", "WB"),
    (r"^st\.? teresa'?s college", "KL"), (r"^lady brabourne college", None),
]
NATIONAL = re.compile(r"indian institute of|national institute of|all india institute|\bnational law\b", re.I)


def slug(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")


# Some AISHE names carry a Windows-1252 apostrophe or dash as a control character
# ("Women\x92s"), or as UTF-8 read the wrong way ("Society\xe2\x80\x99s"); browsers draw a box.
MOJIBAKE = {"\xe2\x80\x99": "'", "\xe2\x80\x98": "'", "\xe2\x80\x93": "-", "\xe2\x80\x94": "-"}
CP1252 = str.maketrans({"\x91": "'", "\x92": "'", "\x93": '"', "\x94": '"', "\x96": "-", "\x97": "-",
                        chr(0x200B): "", chr(0xFFFD): "'"})  # zero-width space, replacement character


def fix_text(text: str) -> str:
    """Repair broken apostrophes and dashes, and HTML codes such as &amp;."""
    text = html.unescape(text)  # "Arts &amp; Science" -> "Arts & Science"
    for bad, good in MOJIBAKE.items():
        text = text.replace(bad, good)
    return re.sub(r"[\x80-\x9f]", "", text.translate(CP1252))


def lower_s(name: str) -> str:
    """Turn "Women'S" (left by capitalising each word) into "Women's"."""
    return re.sub(r"(?<=[A-Za-z])'S\b", "'s", name)


def clean_name(raw: str) -> str:
    """Drop leading serial numbers ("061-...") and tidy ALL-CAPS names for display."""
    name = re.sub(r"^\s*\d+\s*[-.)]\s*", "", fix_text(str(raw))).strip()
    name = re.sub(r"\s+", " ", name).replace(" ,", ",")
    if not name.isupper():
        return lower_s(name)

    first = True

    def fix(m: re.Match) -> str:
        nonlocal first
        word = m.group(0)
        out = word if word in ACRONYMS or len(word) == 1 else (
            word.lower() if (word.lower() in SMALL_WORDS and not first) else word.capitalize())
        first = False
        return out

    return lower_s(re.sub(r"[A-Za-z]+", fix, name))


def classify(name: str, default: str = "degree_college") -> str:
    lower = name.lower()
    for kind, pattern in NAME_RULES:
        if re.search(pattern, lower):
            return kind
    return default


def courses_for(kind: str, name: str) -> list[tuple[str, str, str, float]]:
    if kind in ("degree_college", "university"):
        lower = name.lower()
        named = [c for c, word in zip(GENERAL, ("arts", "science", "commerce")) if word in lower]
        return named or GENERAL
    return COURSES.get(kind, [])


def admits(name: str, state_code: str | None = None) -> str:
    lower = name.lower()
    if WOMEN.search(name) or any(re.search(p, lower) and (s is None or s == state_code) for p, s in WOMEN_ONLY):
        return "women"
    return "men" if MEN.search(name) else "all"


def prominence(source: str, name: str, college_type: str = "") -> int:
    """A rough signal for ordering, until rankings are added: 3 national institutes,
    2 universities, 1 autonomous or university colleges, 0 the rest."""
    if NATIONAL.search(name):
        return 3
    if source == "university":
        return 2
    return 1 if college_type in ("Autonomous College", "Constituent / University College") else 0


def website(raw) -> str:
    url = str(raw or "").strip().rstrip("/")
    if not re.match(r"^(https?://)?(www\.)?[a-z0-9-]+(\.[a-z0-9-]+)+(/\S*)?$", url, re.I):
        return ""
    return url if url.lower().startswith("http") else "http://" + url.lower()


def district_name(state: str, district: str) -> str:
    return f"{district} Delhi" if state == "Delhi" and district in DELHI_DIRECTIONS else district


def convert_rows(universities: list[dict], colleges: list[dict], standalone: list[dict]):
    """Turn AISHE rows into EduNiti tables. Pure function, so it can be tested without Excel."""
    uni_ownership = {r["University Aishe Code"]: UNIVERSITY_OWNERSHIP.get(r["University Type"])
                     for r in colleges if r.get("University Aishe Code")}
    states: dict[str, str] = {}
    districts: dict[str, dict] = {}
    institutions: list[dict] = []
    programs: list[dict] = []

    def add(source: str, r: dict, kind: str, ownership: str, college_type: str = ""):
        state = str(r.get("State") or "").strip()
        code = STATE_CODES.get(state)
        if not code:
            return
        states[code] = STATE_NAMES.get(state, state)
        district = str(r.get("District") or "").strip()
        district_id = ""
        if district and district != "-":
            district_id = f"{code.lower()}-{slug(district)}"
            districts.setdefault(district_id, dict(id=district_id, state_code=code,
                                                   name=district_name(state, district), lat="", lon=""))
        name = clean_name(r["Name"])
        if len(name) > 200:  # a few entries include full postal addresses
            name = name[:199].rstrip(" ,.-") + "…"
        inst_id = str(r["Aishe Code"]).strip().lower()
        institutions.append(dict(
            id=inst_id, name=name, state_code=code, district_id=district_id, kind=kind, ownership=ownership,
            admits=admits(name, code), website=website(r.get("Website")), prominence=prominence(source, name, college_type),
            source_id="aishe", is_sample="false"))
        for course, level, stream, years in courses_for(kind, name):
            programs.append(dict(institution_id=inst_id, name=course, level=level, stream=stream,
                                 duration_years=years, approx_annual_fee_inr="", estimated="true"))

    for r in universities:
        name = str(r["Name"])
        own = uni_ownership.get(str(r["Aishe Code"]).strip()) or ("government" if NATIONAL.search(name) else "unknown")
        add("university", r, classify(name, "university"), own)
    for r in colleges:
        add("college", r, classify(str(r["Name"])), OWNERSHIP.get(str(r.get("Manegement")), "unknown"),
            str(r.get("College Type") or ""))
    for r in standalone:
        kind = STANDALONE_KIND.get(str(r.get("Standalone Type")), "other")
        if kind == "polytechnic":  # some "technical" institutes are really nursing, pharmacy, etc.
            kind = classify(str(r["Name"]), "polytechnic")
            kind = "polytechnic" if kind == "engineering_college" else kind
        add("standalone", r, kind, OWNERSHIP.get(str(r.get("Manegement")), "unknown"))

    state_rows = [dict(code=c, name=n) for c, n in sorted(states.items())]
    return state_rows, sorted(districts.values(), key=lambda d: d["id"]), institutions, programs


# ---------------------------------------------------------------- real course lists
# AISHE's "Know Your Course Availability" export: one row per course at an institution.

COMMON_SHORT = {"B.A.", "B.A.(Hons)", "B.Sc.", "B.Sc.(Hons)", "B.Com.", "B.Com.(Hons)", "B.Tech.", "B.E.",
                "B.B.A.", "B.C.A.", "B.Ed.", "L.L.B.", "M.B.B.S.", "B.Pharm.", "Diploma", "B.Sc.(Nursing)"}
SCIENCE = ("B.Tech", "B.E.", "B.Sc", "M.B.B.S", "B.D.S", "B.Pharm", "B.Arch", "B.A.M.S", "B.H.M.S", "B.U.M.S",
           "B.S.M.S", "B.V.Sc", "B.Agri", "B.P.T", "B.F.Sc", "B.Optom", "B.Ch.E", "B.Chem.Tech", "D.Pharma",
           "D.M.L.T", "B.O.T", "B.Stat")
COMMERCE = ("B.Com",)
ARTS = ("B.A.-", "B.A.(Hons)", "B.F.A", "B.Mus", "B.Litt", "Shastri", "B.Dance", "B.V.A")
NEEDS_A_DEGREE = ("L.L.B.-", "L.L.B.-(", "B.L.-", "B.Ed.", "B.Lib", "B.P.Ed", "B.C.L", "B.G.L", "Shiksha Shastri")
DURATION = [("M.B.B.S", 5.5), ("B.A.M.S", 5.5), ("B.H.M.S", 5.5), ("B.U.M.S", 5.5), ("B.D.S", 5), ("B.Arch", 5),
            ("B.Tech", 4), ("B.E.", 4), ("B.Pharm", 4), ("B.Sc.(Nursing)", 4), ("B.Agri", 4), ("B.V.Sc", 5.5),
            ("B.P.T", 4.5), ("B.Des", 4), ("D.Pharma", 2), ("D.El.Ed", 2), ("D.M.L.T", 2)]
GENERIC_DISCIPLINES = {"arts", "science", "commerce", "other", "general", "-", "none", ""}
JOINABLE_MODES = {"Regular", "Off-Capmus", "Off-Campus"}
# Diplomas that need Class 12 (engineering polytechnic diplomas are joined after Class 10).
AFTER_12_DIPLOMA = re.compile(r"nurs|g\.?n\.?m|a\.?n\.?m|midwi|pharma|el\.?ed|d\.ed|education|teach|medical|"
                              r"m\.?l\.?t|lab|radio|x-ray|physio|optom|ophthal|operation|dialysis|anaes|paramed|"
                              r"health|sanitary|dental|ayurved|homoeo|yoga", re.I)
# Polytechnic-type diplomas, joined after Class 10.
AFTER_10_DIPLOMA = re.compile(r"engineering|technolog|polytechnic|architect|textile|printing|fashion|garment|"
                              r"automobile|mechani|electric|electronic|civil|computer|commercial practice|"
                              r"hotel|catering|food|leather|ceramic|mining|plastic|instrument|interior|"
                              r"apparel|footwear|beauty|cosmetolog|tool|die making|welding|refrigeration", re.I)


def course_from_row(row: dict) -> dict | None:
    """One AISHE course row as an EduNiti program, or None for courses we do not suggest."""
    if str(row.get("Mode") or "").strip() not in JOINABLE_MODES:
        return None
    programme = re.sub(r"\s+", " ", str(row.get("Programme") or "")).strip()
    discipline = re.sub(r"\s+", " ", str(row.get("Discipline") or "")).strip()
    level_raw = str(row.get("Level") or "").strip()
    if not programme:
        return None
    # "B.Tech-M.Tech-Bachelor of Technology, Master of Technology": the code is everything before
    # the dash that starts the description ("Bachelor ...", "Master ...", "Diploma ...").
    m = re.match(r"^(.*?)\s*-\s*((?:Bachelor|Master|Diploma|Doctor|General|Auxiliary|\(Bachelor).*)$", programme)
    short, long_name = (m.group(1), m.group(2)) if m else programme.partition("-")[::2]
    short, long_name = short.strip(), long_name.strip()
    if re.fullmatch(r"[A-Z][\w.&]*\s*-\s*[A-Z][\w.&]*", short):  # dual degree: "B.Tech-M.Tech" -> "B.Tech + M.Tech (integrated)"
        short, long_name = re.sub(r"\s*-\s*", " + ", short) + " (integrated)", ""
    if short == "Diploma":
        name = f"Diploma in {discipline}" if discipline.lower() not in GENERIC_DISCIPLINES else "Diploma"
    else:
        name = short if short in COMMON_SHORT or not long_name else f"{short} ({long_name})"
        if discipline.lower() not in GENERIC_DISCIPLINES and not discipline.lower().startswith("other") \
                and discipline.lower() not in name.lower():
            name = f"{name} {discipline}"
    level = {"Under Graduate": "ug", "Integrated": "ug", "Diploma": "diploma", "Certificate": "certificate"}.get(level_raw)
    if level is None:
        return None
    if level == "ug" and level_raw != "Integrated" and programme.startswith(NEEDS_A_DEGREE):
        level = "pg"  # 3-year LLB, B.Ed and similar need a degree first
    if level == "diploma":
        text = f"{programme} {discipline}"
        # Only polytechnic-type trades are joined after Class 10; everything else needs Class 12.
        if AFTER_12_DIPLOMA.search(text) or not AFTER_10_DIPLOMA.search(text):
            level = "diploma12"
    if level_raw == "Integrated" and programme.startswith("M."):
        level = "pg"  # M.Tech + Ph.D. and similar start after a degree
    stream = ("science" if programme.startswith(SCIENCE) or "Nursing" in programme else
              "commerce" if programme.startswith(COMMERCE) else
              "arts" if programme.startswith(ARTS) else "any")
    # Integrated (dual) degrees run 5 years; "B.Tech-M.Tech" must not take the 4-year B.Tech rule.
    years = 5 if level_raw == "Integrated" else next((y for key, y in DURATION if programme.startswith(key)), 3)
    return dict(institution_id=str(row.get("AisheCode") or "").strip().lower(), name=name[:200], level=level,
                stream=stream, duration_years=years, approx_annual_fee_inr="", estimated="false")


def real_courses(rows: list[dict]) -> dict[str, list[dict]]:
    """Real course lists by institution id, one entry per distinct course name."""
    out: dict[str, dict[str, dict]] = {}
    for row in rows:
        course = course_from_row(row)
        if course and course["institution_id"]:
            out.setdefault(course["institution_id"], {}).setdefault(course["name"].lower(), course)
    return {inst: list(courses.values()) for inst, courses in out.items()}


def _read_xlsx(path: Path) -> list[dict]:
    import openpyxl  # only needed for this one-off conversion

    ws = openpyxl.load_workbook(path, read_only=True).active
    head, rows = None, []
    for r in ws.iter_rows(values_only=True):
        if head is None:
            if r and sum(1 for c in r if c) >= 4:
                head = [str(c).strip() if c else "" for c in r]
            continue
        if any(r):
            rows.append(dict(zip(head, r)))
    return rows


def _write(path: Path, rows: list[dict]) -> None:
    with gzip.open(path, "wt", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0]), lineterminator="\n")
        w.writeheader()
        w.writerows(rows)


def main(src: Path, out: Path) -> None:
    out.mkdir(parents=True, exist_ok=True)
    tables = list(convert_rows(*(_read_xlsx(src / f"aishe_{n}.xlsx") for n in ("universities", "colleges", "standalone"))))
    # Real course lists replace the estimates for every institution that has them.
    course_rows = [r for n in ("ug", "diploma", "integrated") if (src / f"aishe_courses_{n}.xlsx").exists()
                   for r in _read_xlsx(src / f"aishe_courses_{n}.xlsx")]
    if course_rows:
        known = {i["id"] for i in tables[2]}
        real = {k: v for k, v in real_courses(course_rows).items() if k in known}
        # Universities without a real list get no estimate: many teach only postgraduate or research.
        universities = {i["id"] for i in tables[2] if i["kind"] == "university"}
        tables[3] = [p for p in tables[3] if p["institution_id"] not in real and p["institution_id"] not in universities]             + [c for v in real.values() for c in v]
        print(f"real course lists for {len(real)} institutions")
    for name, rows in zip(("states", "districts", "institutions", "programs"), tables):
        _write(out / f"{name}.csv.gz", rows)
        print(f"{name:13} {len(rows)}")


if __name__ == "__main__":
    main(Path(sys.argv[1]), Path(sys.argv[2]))
