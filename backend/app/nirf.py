"""Link NIRF 2025 rankings to AISHE institutions.

NIRF (National Institutional Ranking Framework, Ministry of Education) ranks the best
institutions in each category. Its Institute IDs usually contain the AISHE code
(IR-E-U-0456 is AISHE U-0456), which links them exactly. Institutes of national importance
have NIRF-only IDs (IR-E-I-1074), and rank bands beyond 100 list names only; those are matched
by name within the same state, only when every word of the NIRF name is in the AISHE name.

Source: https://www.nirfindia.org/Rankings/2025/Ranking.html (read 2026-12-02)

Run after app.aishe:   python -m app.nirf data/india
"""
import csv
import gzip
import re
import sys
from pathlib import Path

from .aishe import STATE_CODES

YEAR = 2025
NIRF_STATES = {**STATE_CODES, "Pondicherry": "PY"}
STOP = {"the", "of", "and", "for", "in", "at", "a", "an", "deemed", "to", "be", "university", "s"}
# Which ranking matters for which kind of course. Overall/University/College apply to all.
CATEGORY_LABEL = {
    "Overall": "Overall", "University": "Universities", "College": "Colleges", "Engineering": "Engineering",
    "Management": "Management", "Pharmacy": "Pharmacy", "Medical": "Medical", "Dental": "Dental", "Law": "Law",
    "Architecture": "Architecture", "Agriculture": "Agriculture",
}


def tokens(name: str, keep_place: bool = False) -> set[str]:
    """Significant words: no brackets ("(NSUT)"), no tiny words, and no place after a comma unless
    keep_place. AISHE names keep it: "Indian Institute of Technology, Kanpur" must not look
    the same as "Indian Institute of Technology (Banaras Hindu University), Varanasi"."""
    name = name.split("More Details")[0]
    name = re.sub(r"\([^)]*\)", " ", name)
    if not keep_place:
        name = re.split(r",|\s-\s|-(?=[A-Z][a-z]+$)", name)[0]
    text = re.sub(r"[^a-z0-9 ]", " ", name.lower().replace("&", " and "))
    return {t for t in text.split() if t not in STOP and len(t) > 1}


def rank_value(row: dict) -> int:
    """A sortable rank: the exact rank, or the top of the band (101-150 -> 101)."""
    if row["rank"].strip():
        return int(re.sub(r"\D", "", row["rank"]) or 999)
    return int(row["band"].split("-")[0])


def match(nirf_rows: list[dict], institutions: list[dict]) -> tuple[list[dict], list[dict]]:
    """Return (rankings linked to institution ids, rows that could not be linked)."""
    by_id = {i["id"]: i for i in institutions}
    by_state: dict[str, list[tuple[set[str], set[str], dict]]] = {}
    for inst in institutions:
        by_state.setdefault(inst["state_code"], []).append(
            (tokens(inst["name"], keep_place=True), tokens(inst["name"]), inst))

    linked, unmatched = [], []
    for row in nirf_rows:
        inst = None
        parts = row["nirf_id"].split("-") if row["nirf_id"] else []
        if len(parts) == 4 and parts[2] in ("U", "C", "S"):
            inst = by_id.get(f"{parts[2]}-{parts[3]}".lower())
        if inst is None:
            want = tokens(row["name"])
            state = NIRF_STATES.get(row["state"].strip())
            best = None
            for have, core, candidate in by_state.get(state, []):
                if not want:
                    break
                # The place after the comma counts as a match ("... Technology Kanpur"), but
                # extra words are counted without it, so "Assam University, Silchar" still
                # beats "Assam Skill University" for "Assam University".
                covered = len(want & have) / len(want)
                # every word, or (for names of 4+ words) all but one
                if covered == 1 or (len(want) >= 4 and covered >= 0.75):
                    key = (-covered, len(core - want), -int(candidate.get("prominence") or 0))
                    if best is None or key < best[0]:
                        best = (key, candidate)
            inst = best[1] if best else None
        if inst is None:
            unmatched.append(row)
            continue
        linked.append(dict(
            institution_id=inst["id"], source="NIRF", year=YEAR, category=row["category"],
            rank=rank_value(row), label=row["rank"].strip() or row["band"].strip(),
            score=row.get("score", "").strip(),
        ))
    # One entry per institution and category (NIRF can list a name twice across bands).
    seen, unique = set(), []
    for r in sorted(linked, key=lambda r: r["rank"]):
        if (r["institution_id"], r["category"]) not in seen:
            seen.add((r["institution_id"], r["category"]))
            unique.append(r)
    return unique, unmatched


def main(folder: Path) -> None:
    with gzip.open(folder / "institutions.csv.gz", "rt", encoding="utf-8") as f:
        institutions = list(csv.DictReader(f))
    with (folder / f"nirf_{YEAR}.csv").open(encoding="utf-8") as f:
        nirf_rows = list(csv.DictReader(f))
    linked, unmatched = match(nirf_rows, institutions)
    with gzip.open(folder / "rankings.csv.gz", "wt", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(linked[0]), lineterminator="\n")
        w.writeheader()
        w.writerows(linked)
    print(f"linked {len(linked)} of {len(nirf_rows)}; unmatched {len(unmatched)}")
    for row in unmatched[:15]:
        print("  not found:", row["category"], row["rank"] or row["band"], row["name"], "|", row["state"])


if __name__ == "__main__":
    main(Path(sys.argv[1]))
