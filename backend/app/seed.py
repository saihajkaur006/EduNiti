"""Load CSV data files into the database.

Adding a state or more scholarships means adding rows to these CSV files; no
code changes. List cells use ";" between items, e.g. "ug;pg".

Institutions for all of India come from AISHE (see app/aishe.py) and live in data/india as
.csv.gz files. They replace the sample states, districts, institutions and programs; the
scholarships, exams and careers still come from data/sample.

Run:  python -m app.seed               (uses DATABASE_URL from .env; also rebuilds the chat search index)
      python -m app.seed --sample-only (small sample data only, e.g. for a quick local database)
"""
import argparse
import csv
import gzip
from datetime import date
from pathlib import Path

from sqlalchemy import delete, func, insert, select
from sqlalchemy.orm import Session

from .config import get_settings
from .db import Database
from .fees import apply_fees
from .models import Career, District, Exam, Institution, Program, Ranking, Scholarship, Source, State

# Deleted in this order (children first), loaded in reverse. The search index (documents)
# is not deleted: rebuild_index() updates it and keeps embeddings for unchanged texts.
TABLES = [Ranking, Program, Institution, Scholarship, Exam, Career, District, Source, State]


def _text(v: str | None) -> str | None:
    v = (v or "").strip()
    return v or None


def _list(v: str | None) -> list[str]:
    return [x.strip().lower() for x in (v or "").split(";") if x.strip()]


def _int(v: str | None) -> int | None:
    return int(v) if _text(v) else None


def _float(v: str | None) -> float | None:
    return float(v) if _text(v) else None


def _date(v: str | None) -> date | None:
    return date.fromisoformat(v.strip()) if _text(v) else None


def _bool(v: str | None) -> bool:
    return (v or "true").strip().lower() in ("1", "true", "yes")


def _rows(data_dir: Path, name: str) -> list[dict] | None:
    """Rows of name.csv or name.csv.gz in data_dir; None if neither exists."""
    for path, opener in ((data_dir / f"{name}.csv", open), (data_dir / f"{name}.csv.gz", gzip.open)):
        if path.exists():
            with opener(path, "rt", encoding="utf-8", newline="") as f:
                return list(csv.DictReader(f))
    return None


def _bulk(session: Session, model, rows: list[dict], size: int = 2000) -> None:
    """Insert many rows with a few multi-row INSERTs: one round trip per chunk, not per row,
    which matters for 150,000 rows over a slow connection."""
    for i in range(0, len(rows), size):
        session.execute(insert(model).values(rows[i:i + size]))


def is_empty(session: Session) -> bool:
    return session.scalar(select(func.count()).select_from(State)) == 0


def load_data(session: Session, data_dir: Path, overlay_dir: Path | None = None) -> dict[str, int]:
    """Replace all catalogue data with the CSV files in data_dir. Files present in overlay_dir
    (e.g. the all-India states, districts, institutions and programs) are used instead."""
    for table in TABLES:
        session.execute(delete(table))

    rows: dict[str, list[dict]] = {}
    for name in ("states", "districts", "sources", "institutions", "programs", "rankings", "scholarships", "exams",
                 "careers"):
        over = _rows(overlay_dir, name) if overlay_dir else None
        rows[name] = over if over is not None else (_rows(data_dir, name) or [])
    # Keep known district coordinates from the sample data (the overlay has none yet).
    coords = {r["id"]: r for r in _rows(data_dir, "districts") or [] if _text(r.get("lat"))}
    for r in rows["districts"]:
        if not _text(r.get("lat")) and r["id"] in coords:
            r["lat"], r["lon"] = coords[r["id"]]["lat"], coords[r["id"]]["lon"]

    session.add_all(State(code=r["code"].strip().upper(), name=r["name"].strip()) for r in rows["states"])
    session.flush()
    _bulk(session, District, [dict(id=r["id"].strip(), state_code=r["state_code"].strip().upper(),
                                   name=r["name"].strip(), lat=_float(r.get("lat")), lon=_float(r.get("lon")))
                              for r in rows["districts"]])
    session.add_all(Source(id=r["id"].strip(), title=r["title"].strip(), url=_text(r.get("url")),
                           last_checked=_date(r.get("last_checked"))) for r in rows["sources"])
    session.flush()

    _bulk(session, Institution, [dict(
        id=r["id"].strip(), name=r["name"].strip(), state_code=r["state_code"].strip().upper(),
        district_id=_text(r.get("district_id")), kind=r["kind"].strip(), ownership=r["ownership"].strip(),
        admits=(_text(r.get("admits")) or "all").lower(), prominence=_int(r.get("prominence")) or 0,
        website=_text(r.get("website")), source_id=_text(r.get("source_id")), is_sample=_bool(r.get("is_sample")),
    ) for r in rows["institutions"]])

    _bulk(session, Program, [dict(
        institution_id=r["institution_id"].strip(), name=r["name"].strip(), level=r["level"].strip(),
        stream=r["stream"].strip(), duration_years=_float(r.get("duration_years")),
        approx_annual_fee_inr=_int(r.get("approx_annual_fee_inr")),
        estimated=(r.get("estimated") or "false").strip().lower() == "true",
    ) for r in rows["programs"]], size=3000)

    if rows["rankings"]:
        _bulk(session, Ranking, [dict(
            institution_id=r["institution_id"].strip(), source=r["source"].strip(), year=int(r["year"]),
            category=r["category"].strip(), rank=int(r["rank"]), label=r["label"].strip(), score=_float(r.get("score")),
        ) for r in rows["rankings"]])

    session.add_all(Scholarship(
        id=r["id"].strip(), name=r["name"].strip(), provider=r["provider"].strip(),
        scope=(r.get("scope") or "central").strip(), state_code=(_text(r.get("state_code")) or "").upper() or None,
        levels=_list(r.get("levels")), categories=_list(r.get("categories")), genders=_list(r.get("genders")),
        max_family_income_inr=_int(r.get("max_family_income_inr")), min_marks_percent=_float(r.get("min_marks_percent")),
        eligibility_note=_text(r.get("eligibility_note")), benefit=_text(r.get("benefit")),
        application_window=_text(r.get("application_window")), official_url=_text(r.get("official_url")),
        source_id=_text(r.get("source_id")), is_sample=_bool(r.get("is_sample")),
    ) for r in rows["scholarships"])

    session.add_all(Exam(
        id=r["id"].strip(), name=r["name"].strip(), conducting_body=r["conducting_body"].strip(),
        level=r["level"].strip(), streams=_list(r.get("streams")), official_url=_text(r.get("official_url")),
        source_id=_text(r.get("source_id")), is_sample=_bool(r.get("is_sample")),
    ) for r in rows["exams"])

    session.add_all(Career(
        id=r["id"].strip(), name=r["name"].strip(), riasec=r["riasec"].strip().upper(),
        streams=_list(r.get("streams")), course_keywords=[k.strip() for k in (r.get("course_keywords") or "").split(";") if k.strip()],
        exam_ids=_list(r.get("exam_ids")), description=_text(r.get("description")),
        source_id=_text(r.get("source_id")), is_sample=_bool(r.get("is_sample")),
    ) for r in rows["careers"])
    session.flush()

    counts = {name: len(r) for name, r in rows.items()}
    if overlay_dir:  # official fees for the colleges whose fee documents were checked
        counts["fees"] = apply_fees(session, overlay_dir / "fees.csv")
    return counts


def main() -> None:
    settings = get_settings()
    parser = argparse.ArgumentParser(description="Load EduNiti CSV data into the database")
    parser.add_argument("--data-dir", type=Path, default=settings.sample_data_dir)
    parser.add_argument("--india-dir", type=Path, default=settings.india_data_dir,
                        help="all-India institutions (data/india); used when it exists")
    parser.add_argument("--sample-only", action="store_true", help="ignore --india-dir")
    args = parser.parse_args()
    overlay = None if args.sample_only or not args.india_dir.exists() else args.india_dir

    from .llm.embeddings import build_embedder
    from .migrate import upgrade_database
    from .services.search import embed_missing, rebuild_index

    upgrade_database(settings.database_url)
    db = Database(settings.database_url)
    embedder = build_embedder(settings)
    with db.SessionLocal() as session:
        counts = load_data(session, args.data_dir, overlay)
        counts.update(rebuild_index(session, embedder))
        session.commit()
    for name, n in counts.items():
        print(f"{name:13} {n}")
    if embedder:
        print("embedding search documents (paced to the provider's free limit)...")
        from .llm.client import ProviderError
        try:
            total = embed_missing(db.SessionLocal, embedder, progress=lambda n: print(f"  {n} embedded", flush=True))
            print(f"embedded      {total}")
        except ProviderError as e:
            print(f"embedding stopped by the provider ({str(e)[:100]}...). "
                  "Chat uses keyword search until you run: python -m app.embed")


if __name__ == "__main__":
    main()
