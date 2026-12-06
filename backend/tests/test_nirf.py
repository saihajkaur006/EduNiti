"""Linking NIRF ranks to AISHE institutions by name."""
from app.nirf import match

INSTS = [
    {"id": "u-0701", "name": "Indian Institute of Technology (Banaras Hindu University), Varanasi", "state_code": "UP", "prominence": "3"},
    {"id": "u-0517", "name": "Indian Institute of Technology, Kanpur", "state_code": "UP", "prominence": "3"},
    {"id": "u-1", "name": "Assam University, Silchar", "state_code": "AS", "prominence": "2"},
    {"id": "u-2", "name": "Assam Skill University, Assam", "state_code": "AS", "prominence": "2"},
]


def row(name, state, rank="5", nirf_id="IR-O-I-1075"):
    return {"category": "Overall", "rank": rank, "band": "", "nirf_id": nirf_id, "name": name, "state": state, "score": ""}


def test_the_place_after_the_comma_tells_institutes_apart():
    linked, _ = match([row("Indian Institute of Technology Kanpur", "Uttar Pradesh"),
                       row("Indian Institute of Technology (Banaras Hindu University) Varanasi", "Uttar Pradesh", "31", "IR-O-I-9999")], INSTS)
    assert {r["institution_id"]: r["rank"] for r in linked} == {"u-0517": 5, "u-0701": 31}


def test_extra_words_still_decide_between_close_names():
    linked, _ = match([row("Assam University", "Assam", "", "")
                       | {"band": "101-150"}], INSTS)
    assert [r["institution_id"] for r in linked] == ["u-1"]
