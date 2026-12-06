"""Official tuition fees for colleges whose fee documents have been read (data/india/fees.csv).

AISHE has no fees, so fees are added only where an official 2025-26 fee document was checked.
Each row sets the yearly tuition on matching undergraduate courses of one institution, with the
document it came from and the fee waiver that document states.

Run:  python -m app.fees     (updates the fees in the database from DATABASE_URL, nothing else)
"""
import csv
import re
from pathlib import Path

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from .models import Program

WAIVERS = {"income_waiver"}
BASES = {"official", "iit_rate"}


def read_fees(path: Path) -> list[dict]:
    if not path.exists():
        return []
    with open(path, encoding="utf-8", newline="") as f:
        rows = list(csv.DictReader(line for line in f if not line.startswith("#")))
    for r in rows:
        assert r["basis"] in BASES and r["waiver"] in WAIVERS | {""}, r
        r["pattern"] = re.compile(r["programs"])
        r["tuition"] = int(r["tuition_per_year_inr"])
    return rows


def fee_note(row: dict) -> str:
    """Stored with the course: how the fee is known, and the waiver, e.g. 'official;income_waiver'."""
    return ";".join(x for x in (row["basis"], row["waiver"]) if x)


def apply_fees(session: Session, path: Path) -> int:
    """Sets fees on matching courses. Returns the number of courses updated."""
    count = 0
    for row in read_fees(path):
        progs = session.scalars(select(Program).where(Program.institution_id == row["institution_id"],
                                                      Program.level == "ug")).all()
        for p in progs:
            if row["pattern"].search(p.name):
                p.approx_annual_fee_inr = row["tuition"]
                p.fee_source_url = row["source_url"]
                p.fee_note = fee_note(row)
                count += 1
    session.flush()
    return count


def main() -> None:
    from .config import get_settings
    from .db import Database

    s = get_settings()
    db = Database(s.database_url)
    with db.SessionLocal() as session:
        session.execute(update(Program).where(Program.fee_source_url.is_not(None))
                        .values(approx_annual_fee_inr=None, fee_source_url=None, fee_note=None))
        n = apply_fees(session, s.india_data_dir / "fees.csv")
        session.commit()
    print(f"Official fees set on {n} courses")


if __name__ == "__main__":
    main()
