"""Career interest codes come from O*NET."""
import csv
from pathlib import Path

from app.onet import riasec_code

DATA = Path(__file__).resolve().parents[1] / "data"


def test_code_uses_high_points_then_fills_from_scores():
    oi = {"x": {"R": 1, "I": 6, "A": 2, "S": 3, "E": 4, "C": 5}}
    assert riasec_code("x", oi, {"x": [2, 6, 0]}) == "ICE"  # third high point missing: next highest score
    assert riasec_code("x", oi, {"x": [2, 6, 5]}) == "ICE"
    assert riasec_code("x", oi, {"x": [0, 0, 0]}) is None
    assert riasec_code("missing", oi, {}) is None


def test_every_career_is_checked_except_the_labelled_estimate():
    rows = list(csv.DictReader(open(DATA / "sample" / "careers.csv", encoding="utf-8")))
    assert len(rows) >= 80
    estimates = [r["id"] for r in rows if r["is_sample"] == "true"]
    assert estimates == ["defence-officer"]  # O*NET has no interest data for military jobs
    for r in rows:
        assert len(r["riasec"]) == 3 and set(r["riasec"]) <= set("RIASEC"), r["id"]
        if r["is_sample"] == "false":
            assert r["source_id"] == "onet" and r["onet_title"], r["id"]
