"""Build data/sample/careers.csv from the career map and O*NET interest codes.

Each EduNiti career is linked to its closest O*NET occupation (data/onet/career_map.csv).
Its three-letter RIASEC code comes from O*NET's "high-point" interest codes: the first and
second high points, and the third (or, when O*NET gives none, the next highest interest score).
The Indian side (Class 12 streams, course keywords, entrance exams, description) is EduNiti's own.

Source: O*NET 30.2 Database, U.S. Department of Labor, Employment and Training Administration
(USDOL/ETA), https://www.onetcenter.org/database.html, used under the CC BY 4.0 licence.
O*NET is a trademark of USDOL/ETA. EduNiti has modified the data (kept only interest codes).

Run:  python -m app.onet
"""
import csv
from pathlib import Path

DATA = Path(__file__).resolve().parent.parent / "data"
LETTERS = "RIASEC"  # O*NET high-point values 1..6
# O*NET has no interest data for military occupations: EduNiti's own estimate, labelled as such.
ESTIMATES = {"defence-officer": "RES"}


def riasec_code(onet_code: str, oi: dict[str, dict[str, float]], ih: dict[str, list[int]]) -> str | None:
    points = [p for p in ih.get(onet_code, []) if p]
    if not points:
        return None
    code = [LETTERS[p - 1] for p in points]
    scores = oi.get(onet_code, {})
    for letter, _ in sorted(scores.items(), key=lambda kv: -kv[1]):
        if len(code) == 3:
            break
        if letter not in code:
            code.append(letter)
    return "".join(code[:3])


def load_onet(folder: Path):
    oi: dict[str, dict[str, float]] = {}
    ih: dict[str, list[int]] = {}
    with (folder / "Interests.txt").open(encoding="utf-8") as f:
        for r in csv.DictReader(f, delimiter="\t"):
            code = r["O*NET-SOC Code"]
            if r["Scale ID"] == "OI":
                oi.setdefault(code, {})[r["Element Name"][0]] = float(r["Data Value"])
            elif r["Scale ID"] == "IH":
                ih.setdefault(code, [0, 0, 0])
                slot = ("First", "Second", "Third").index(r["Element Name"].split()[0])
                ih[code][slot] = int(float(r["Data Value"]))
    with (folder / "Occupation Data.txt").open(encoding="utf-8") as f:
        titles = {r["O*NET-SOC Code"]: r["Title"] for r in csv.DictReader(f, delimiter="\t")}
    return oi, ih, titles


def build(folder: Path = DATA / "onet") -> list[dict]:
    oi, ih, titles = load_onet(folder)
    with (folder / "career_map.csv").open(encoding="utf-8") as f:
        careers = list(csv.DictReader(f))
    out = []
    for c in careers:
        code = riasec_code(c["onet_code"], oi, ih)
        checked = code is not None
        out.append(dict(
            id=c["id"], name=c["name"], riasec=code or ESTIMATES[c["id"]], streams=c["streams"],
            course_keywords=c["course_keywords"], exam_ids=c["exam_ids"], description=c["description"],
            source_id="onet" if checked else "sample", is_sample="false" if checked else "true",
            onet_code=c["onet_code"], onet_title=titles.get(c["onet_code"], ""),
        ))
    return out


def main() -> None:
    rows = build()
    with (DATA / "sample" / "careers.csv").open("w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0]), lineterminator="\n")
        w.writeheader()
        w.writerows(rows)
    print(f"{len(rows)} careers, {sum(r['is_sample'] == 'false' for r in rows)} with O*NET interest codes")


if __name__ == "__main__":
    main()
