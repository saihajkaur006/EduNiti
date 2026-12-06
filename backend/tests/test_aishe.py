"""The AISHE converter (all-India institutions) and loading its output."""
import csv
import gzip

from app.aishe import admits, classify, clean_name, convert_rows, courses_for, prominence, website
from app.config import Settings
from app.db import Database
from app.models import District, Institution, Program
from app.seed import load_data
from app.services.ranking import course_link
from app.models import Career


def uni(code, name, state="Delhi", district="South West"):
    return {"Aishe Code": code, "Name": name, "State": state, "District": district, "Website": "www.x.ac.in"}


def college(code, name, mgmt="Private Un-Aided", ctype="Affiliated College", state="Punjab", district="Patiala",
            uni_code="U-1", uni_type="State Public University"):
    return {"Aishe Code": code, "Name": name, "State": state, "District": district, "Website": "-",
            "College Type": ctype, "Manegement": mgmt, "University Aishe Code": uni_code, "University Type": uni_type}


def test_names_are_tidied():
    assert clean_name("061-PT. SRI JAGANNATH PRASAD MAHAVIDHYALAYA") == "Pt. SRI Jagannath Prasad Mahavidhyalaya"
    assert clean_name("GOVERNMENT COLLEGE OF ENGINEERING AND TECHNOLOGY") == \
        "Government College of Engineering and Technology"
    assert clean_name("IIT KANPUR") == "IIT Kanpur"
    assert clean_name("Hindu College") == "Hindu College"  # mixed case is left alone


def test_kind_comes_from_the_name():
    assert classify("Government College of Engineering, Jammu") == "engineering_college"
    assert classify("Paramedical Training Centre") == "degree_college"  # "paramedical" is not "medical"
    assert classify("Government Medical College, Srinagar") == "medical_college"
    assert classify("Shivaji Education Society's Arts College") == "degree_college"  # society name, not B.Ed
    assert classify("Sri Sai College of Education") == "education_college"
    assert classify("Indian Institute of Technology, Delhi", "university") == "engineering_college"


def test_general_colleges_get_the_degrees_their_name_mentions():
    assert [c[0] for c in courses_for("degree_college", "P.M.B. Gujarati Arts College")] == ["B.A."]
    assert [c[0] for c in courses_for("degree_college", "Arts and Commerce College")] == ["B.A.", "B.Com"]
    assert [c[0] for c in courses_for("degree_college", "Government Degree College")] == ["B.A.", "B.Sc.", "B.Com"]


def test_estimated_courses_link_to_careers():
    nurse = Career(id="n", name="Nurse", riasec="SIR", streams=[], course_keywords=["Nursing"], exam_ids=[])
    se = Career(id="se", name="Software Engineer", riasec="IRC", streams=[], course_keywords=["Computer", "B.Sc"],
                exam_ids=[])
    nursing = courses_for("nursing_school", "City Nursing School")[0][0]
    btech = courses_for("engineering_college", "X Engineering College")[0][0]
    assert course_link(Program(name=nursing), nurse) == 1.0
    assert course_link(Program(name=btech), se) == 1.0


def test_womens_colleges_prominence_and_websites():
    assert admits("Government Mahila Mahavidyalaya") == "women"
    assert admits("Kanya Gurukul") == "women"
    assert admits("Government Boys College") == "men"
    assert admits("Hindu College") == "all"
    assert prominence("university", "Indian Institute of Technology, Delhi") == 3
    assert prominence("university", "Punjabi University") == 2
    assert prominence("college", "X College", "Autonomous College") == 1
    assert website("WWW.JPCOLLEGE.IN") == "http://www.jpcollege.in"
    assert website("-") == "" and website("not a site") == ""


def test_convert_rows_builds_linked_tables():
    states, districts, insts, progs = convert_rows(
        [uni("U-1", "Punjabi University", "Punjab", "Patiala")],
        [college("C-1", "GOVT. MAHILA COLLEGE", mgmt="State Government"),
         college("C-2", "Somewhere College", state="Atlantis")],  # unknown state: skipped
        [{"Aishe Code": "S-1", "Name": "Government Polytechnic, Rajpura", "State": "Punjab", "District": "Patiala",
          "Standalone Type": "Technical/Polytechnic", "Manegement": "State Government"}],
    )
    assert states == [{"code": "PB", "name": "Punjab"}]
    assert [d["id"] for d in districts] == ["pb-patiala"]
    by_id = {i["id"]: i for i in insts}
    assert set(by_id) == {"u-1", "c-1", "s-1"}
    assert by_id["u-1"]["ownership"] == "government"  # from the affiliated colleges' university type
    assert by_id["c-1"]["admits"] == "women" and by_id["c-1"]["name"] == "Govt. Mahila College"
    assert by_id["s-1"]["kind"] == "polytechnic"
    assert all(p["estimated"] == "true" for p in progs)
    assert {p["name"] for p in progs if p["institution_id"] == "s-1"} >= {"Diploma in Civil Engineering"}


def test_delhi_districts_keep_their_ids_and_get_readable_names():
    _, districts, _, _ = convert_rows([uni("U-9", "Delhi Technological University", "Delhi", "North West")], [], [])
    assert districts[0]["id"] == "dl-north-west" and districts[0]["name"] == "North West Delhi"


def _write_gz(path, rows):
    with gzip.open(path, "wt", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0]), lineterminator="\n")
        w.writeheader()
        w.writerows(rows)


def test_india_overlay_replaces_sample_institutions(tmp_path):
    states, districts, insts, progs = convert_rows(
        [uni("U-1", "University of Jammu", "Jammu and Kashmir", "Jammu")],
        [college("C-1", "Government Degree College Baramulla", state="Jammu and Kashmir", district="Baramulla",
                 mgmt="State Government")], [])
    for name, rows in zip(("states", "districts", "institutions", "programs"), (states, districts, insts, progs)):
        _write_gz(tmp_path / f"{name}.csv.gz", rows)
    db = Database("sqlite://")
    db.create_tables()
    with db.SessionLocal() as session:
        counts = load_data(session, Settings().sample_data_dir, tmp_path)
        session.commit()
        assert counts["institutions"] == 2 and counts["scholarships"] >= 6  # scholarships still from sample
        assert {i.id for i in session.query(Institution)} == {"u-1", "c-1"}
        assert all(p.estimated for p in session.query(Program))
        # Known coordinates from the sample data are kept for matching district ids.
        assert session.get(District, "jk-baramulla").lat is not None


def test_ranked_colleges_anywhere_in_india_come_before_local_unranked_ones():
    from app.models import Ranking, State
    from app.schemas import StudentProfile
    from app.services.recommend import MIN_CANDIDATES, eligible_colleges

    db = Database("sqlite://")
    db.create_tables()
    with db.SessionLocal() as s:
        s.add_all([State(code="UP", name="Uttar Pradesh"), State(code="TN", name="Tamil Nadu")])
        s.add_all([District(id="up-agra", state_code="UP", name="Agra"),
                   District(id="tn-chennai", state_code="TN", name="Chennai")])
        s.flush()
        for i in range(MIN_CANDIDATES + 5):  # many ordinary colleges in the student's own district
            s.add(Institution(id=f"c-{i}", name=f"Agra College {i:02}", state_code="UP", district_id="up-agra",
                              kind="degree_college", ownership="private"))
        s.add(Institution(id="u-iitm", name="IIT Madras", state_code="TN", district_id="tn-chennai",
                          kind="engineering_college", ownership="government", prominence=3))
        s.add(Institution(id="c-ranked", name="Loyola College", state_code="TN", district_id="tn-chennai",
                          kind="degree_college", ownership="government_aided"))
        s.flush()
        for inst_id in [f"c-{i}" for i in range(MIN_CANDIDATES + 5)] + ["u-iitm", "c-ranked"]:
            s.add(Program(institution_id=inst_id, name="B.Sc.", level="ug", stream="science", estimated=True))
        s.add(Ranking(institution_id="c-ranked", source="NIRF", year=2025, category="College", rank=7, label="7"))
        s.commit()

        student = StudentProfile(class_level="12", state="UP", district="Agra", current_stream="science")
        found = [inst.id for inst, _ in eligible_colleges(s, student, s.get(District, "up-agra"))]
        assert set(found[:2]) == {"u-iitm", "c-ranked"}  # from another state, ahead of local colleges
        assert found[0] == "c-ranked"  # a NIRF rank comes first
        assert len(found) >= MIN_CANDIDATES  # local colleges fill in, because only two are ranked


def test_known_womens_colleges_without_women_in_the_name():
    assert admits("Miranda House") == "women"
    assert admits("Gargi College") == "women"
    assert admits("Vivekananda College", "DL") == "women"
    assert admits("Vivekananda College", "KA") == "all"  # many co-ed colleges share the name


def test_real_course_rows_become_programs():
    from app.aishe import course_from_row, real_courses

    def row(programme, discipline="Arts", level="Under Graduate", mode="Regular", code="C-1"):
        return {"AisheCode": code, "Programme": programme, "Discipline": discipline, "Level": level, "Mode": mode}

    btech = course_from_row(row("B.Tech.-Bachelor of Technology", "Computer Engineering"))
    assert btech["name"] == "B.Tech. Computer Engineering" and btech["stream"] == "science"
    assert btech["duration_years"] == 4 and btech["estimated"] == "false" and btech["institution_id"] == "c-1"
    assert course_from_row(row("B.A.-Bachelor of Arts"))["name"] == "B.A."  # generic discipline left out
    assert course_from_row(row("B.Com.-Bachelor of Commerce", "Commerce"))["stream"] == "commerce"
    gnm = course_from_row(row("G.N.M.-General Nursing & Midwifery", "Nursing", level="Diploma"))
    assert gnm["name"] == "G.N.M. (General Nursing & Midwifery)" and gnm["level"] == "diploma12"
    assert course_from_row(row("Diploma-Diploma", "Civil Engineering", level="Diploma"))["name"] == \
        "Diploma in Civil Engineering"
    assert course_from_row(row("L.L.B.-Bachelor of Law or Laws", "Law"))["level"] == "pg"  # needs a degree
    integ = course_from_row(row("B.Tech-M.Tech-Bachelor of Technology, Master of Technology",
                                "Computer Engineering", level="Integrated"))
    assert integ["name"] == "B.Tech + M.Tech (integrated) Computer Engineering" and integ["level"] == "ug"
    assert integ["duration_years"] == 5  # not the 4-year B.Tech rule
    xray = course_from_row(row("D.X-ray-Diploma in X-ray Technology", "Radiology", level="Diploma"))
    assert "integrated" not in xray["name"] and xray["name"].startswith("D.X-ray")
    assert course_from_row(row("M.Tech. -Master of Technology and Ph.D.-Doctor of Philosophy", "Engineering",
                               level="Integrated"))["level"] == "pg"
    assert course_from_row(row("B.Sc.(Nursing)-Bachelor of Science in Nursing", "Nursing"))["name"] ==         "B.Sc.(Nursing)"
    assert course_from_row(row("B.A.-Bachelor of Arts", mode="Distance")) is None  # not a college to join
    lists = real_courses([row("B.A.-Bachelor of Arts"), row("B.A.-Bachelor of Arts"), row("B.Sc.-Bachelor of Science",
                                                                                       "Science")])
    assert [c["name"] for c in lists["c-1"]] == ["B.A.", "B.Sc."]


def test_dual_degrees_listed_as_undergraduate_get_clean_names():
    from app.aishe import course_from_row
    row = {"AisheCode": "U-1", "Programme": "B.Com-L.L.B.-Bachelor of Commerce, Bachelor of Law",
           "Discipline": "Law", "Level": "Integrated", "Mode": "Regular"}
    assert course_from_row(row)["name"] == "B.Com + L.L.B. (integrated) Law"


def test_diplomas_that_need_class_12_are_kept_apart():
    from app.aishe import course_from_row
    row = lambda prog, disc: {"AisheCode": "S-1", "Programme": prog, "Discipline": disc, "Level": "Diploma",
                              "Mode": "Regular"}
    assert course_from_row(row("Diploma-Diploma", "Civil Engineering"))["level"] == "diploma"
    assert course_from_row(row("G.N.M.-General Nursing & Midwifery", "Nursing"))["level"] == "diploma12"
    assert course_from_row(row("D.Pharma-Diploma in Pharmacy", "Pharmacy"))["level"] == "diploma12"
    assert course_from_row(row("D.El.Ed.-Diploma in Elementary Education", "Education"))["level"] == "diploma12"


def test_listed_courses_count_more_than_estimated_ones():
    from app.services.ranking import course_relevance
    nurse = Career(id="n", name="Nurse", riasec="SIR", streams=[], course_keywords=["Nursing"], exam_ids=[])
    listed, _ = course_relevance([Program(name="B.Sc. Nursing", estimated=False)], [nurse])
    guessed, why = course_relevance([Program(name="B.Sc. Nursing", estimated=True)], [nurse])
    assert listed == 1.0 and guessed == 0.8
    assert why == "Offers B.Sc. Nursing, a path to Nurse"


def test_only_polytechnic_type_diplomas_are_after_class_10():
    from app.aishe import course_from_row
    row = lambda disc: {"AisheCode": "U-1", "Programme": "Diploma-Diploma", "Discipline": disc, "Level": "Diploma",
                        "Mode": "Regular"}
    assert course_from_row(row("Mechanical Engineering"))["level"] == "diploma"
    assert course_from_row(row("Fashion Technology"))["level"] == "diploma"
    for later in ("Psychology", "Social Work", "English", "Area Studies", "Medical Lab Technology"):
        assert course_from_row(row(later))["level"] == "diploma12", later


def test_niche_careers_still_get_colleges_that_teach_for_them():
    from app.models import State
    from app.schemas import StudentProfile
    from app.services.recommend import colleges_for_career

    db = Database("sqlite://")
    db.create_tables()
    with db.SessionLocal() as s:
        s.add(State(code="UP", name="Uttar Pradesh"))
        s.flush()
        s.add_all([Institution(id="c-pe", name="Physical Education College", state_code="UP", kind="degree_college",
                               ownership="government"),
                   Institution(id="c-ba", name="Arts College", state_code="UP", kind="degree_college",
                               ownership="government")])
        s.flush()
        s.add_all([Program(institution_id="c-pe", name="B.P.E. (Bachelor of Physical Education)", level="ug",
                           stream="any"),
                   Program(institution_id="c-ba", name="B.A.", level="ug", stream="arts")])
        s.commit()
        coach = Career(id="sports-coach", name="Sports Coach", riasec="SRE", streams=[],
                       course_keywords=["Physical Education", "B.P.E.", "Sports"], exam_ids=[])
        student = StudentProfile(class_level="12", state="UP", current_stream="science")
        assert [i.id for i, _ in colleges_for_career(s, student, coach, set())] == ["c-pe"]
        assert colleges_for_career(s, student, coach, {"c-pe"}) == []


def test_broken_apostrophes_and_dashes_are_repaired():
    from app.aishe import clean_name
    assert clean_name("Assam Women\x92S University") == "Assam Women's University"
    assert clean_name("EDUCATION SOCIETY\xe2\x80\x99S COLLEGE") == "Education Society's College"
    assert clean_name("ST JOSEPH'S COMMERCE COLLEGE") == "St Joseph's Commerce College"
    assert clean_name("College, Mumbai \x96 400 067") == "College, Mumbai - 400 067"
    assert clean_name("Govt.\u200b College") == "Govt. College"


def test_html_codes_and_all_caps_possessives_are_tidied():
    from app.aishe import clean_name
    assert clean_name("ALBERTIAN INSTITUTE OF SCIENCE &amp; TECHNOLOGY") == "Albertian Institute of Science & Technology"
    assert clean_name("ST JOSEPH\x92S COLLEGE OF NURSING") == "St Joseph's College of Nursing"
