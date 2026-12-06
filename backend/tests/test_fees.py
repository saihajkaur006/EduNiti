"""Official fees from data/india/fees.csv, and the waivers their documents state."""
from app.config import BACKEND_DIR
from app.fees import read_fees
from app.models import Program
from app.schemas import StudentProfile
from app.services.ranking import tuition_payable

FEES = BACKEND_DIR / "data" / "india" / "fees.csv"


def test_every_fee_has_an_official_source():
    rows = read_fees(FEES)
    assert len(rows) >= 20
    for r in rows:
        assert r["source_url"].startswith("https://") and r["checked"]
        assert 0 < r["tuition"] <= 1_000_000
        assert r["pattern"].search("B.Tech. Computer Engineering")  # covers the B.Tech
    official = [r for r in rows if r["basis"] == "official"]
    assert {r["institution_id"] for r in official} >= {"u-0100", "u-0701", "u-0878", "u-0467"}


def iit(**profile) -> tuple[int, str | None]:
    p = Program(name="B.Tech.", level="ug", stream="science", approx_annual_fee_inr=200_000,
                fee_note="official;income_waiver")
    return tuition_payable(p, StudentProfile(class_level="12", state="DL", **profile))


def test_waivers_follow_the_fee_documents():
    assert iit() == (200_000, None)
    assert iit(family_income_inr=900_000) == (200_000, None)
    assert iit(family_income_inr=300_000)[0] == 66_667  # one third
    assert iit(family_income_inr=80_000)[0] == 0
    assert iit(category="sc")[0] == 0 and iit(category="st")[0] == 0
    assert iit(category="obc", family_income_inr=700_000)[0] == 200_000
    plain = Program(name="B.Tech.", level="ug", stream="science", approx_annual_fee_inr=150_000, fee_note="official")
    assert tuition_payable(plain, StudentProfile(class_level="12", state="DL", category="sc")) == (150_000, None)
