"""Evaluate EduNiti's advice end to end against a running backend (real AI, real data).

Each test student in profiles.json is sent to POST /recommend and the answer is checked
with plain rules a careers counsellor would agree with. Results go to evaluation/report.md
(human-readable) and evaluation/results.json (raw).

Run (backend running on port 8000):
    python -m evaluation.run
    python -m evaluation.run --only sci-cs-boy-up --base http://127.0.0.1:8000
"""
import argparse
import json
import statistics
import time
import urllib.error
import urllib.request
from datetime import datetime
from pathlib import Path

HERE = Path(__file__).resolve().parent
CAN_STUDY = {"science": {"science", "commerce", "arts"}, "commerce": {"commerce", "arts"},
             "arts": {"arts"}, "vocational": {"vocational"}}
NEXT_LEVELS = {"10": {"diploma", "certificate"}, "12": {"ug", "diploma12"}}
CHECKS = {
    "answered": "Got a valid answer",
    "careers_fit_stream": "Careers are open to the student's Class 12 stream",
    "careers_expected": "An expected career is suggested",
    "colleges_present": "At least one college is suggested (Class 12)",
    "colleges_fit_careers": "Every college teaches a course leading to the careers",
    "colleges_admit_student": "Every college admits the student (women-only / men-only)",
    "colleges_right_level": "Courses shown are the right level (diploma after 10, degree after 12)",
    "colleges_fit_stream": "Courses shown are open to the student's stream",
    "colleges_unique": "No college is listed twice",
    "colleges_ranked": "At least one NIRF-ranked college (Class 12)",
    "scholarships_eligible": "Every scholarship's rules fit the student",
    "scholarships_expected": "Expected scholarships are listed",
    "scholarships_forbidden": "Ineligible scholarships are not listed",
    "language": "Advice is in the language asked for",
}


def _get(base: str, path: str):
    with urllib.request.urlopen(base + path, timeout=60) as r:
        return json.load(r)


def _post(base: str, path: str, body: dict):
    req = urllib.request.Request(base + path, data=json.dumps(body).encode(), method="POST",
                                 headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=240) as r:
        return json.load(r)


def check(case: dict, ans: dict, careers: dict) -> dict[str, tuple[bool, str] | None]:
    """Each check gives (passed, detail), or None when it does not apply to this student."""
    p = case["profile"]
    level, stream, gender = p["class_level"], p.get("current_stream"), p.get("gender")
    out: dict[str, tuple[bool, str] | None] = {k: None for k in CHECKS}
    out["answered"] = (True, "")

    ids = [c["career_id"] for c in ans["careers"]]
    if level == "12" and stream:
        bad = [i for i in ids if careers.get(i) and not CAN_STUDY[stream] & set(careers[i])]
        out["careers_fit_stream"] = (not bad, f"not open to {stream}: {bad}" if bad else "")
    if case.get("expect_careers_any"):
        hit = set(ids) & set(case["expect_careers_any"])
        out["careers_expected"] = (bool(hit), f"got {ids}, expected one of {case['expect_careers_any']}")

    cols = ans["colleges"]
    if level == "12":  # after Class 10 the advice is about a stream; no college can be right
        out["colleges_present"] = (bool(cols), "no colleges")
    if cols:
        no_reason = [c["name"] for c in cols if not any(r.startswith("Offers") for r in c["match"]["reasons"])]
        out["colleges_fit_careers"] = (not no_reason, f"no course reason: {no_reason}")
        wrong = [c["name"] for c in cols
                 if (gender == "male" and c["admits"] == "women") or (gender == "female" and c["admits"] == "men")]
        out["colleges_admit_student"] = (not wrong, f"cannot join: {wrong}")
        bad_level = [f"{c['name']}: {p_['name']} ({p_['level']})" for c in cols for p_ in c["programs"]
                     if p_["level"] not in NEXT_LEVELS[level]]
        out["colleges_right_level"] = (not bad_level, f"{bad_level[:3]}")
        if level == "12" and stream:
            allowed = CAN_STUDY[stream] | {"any"}
            bad_stream = [f"{c['name']}: {p_['name']} ({p_['stream']})" for c in cols for p_ in c["programs"]
                          if p_["stream"] not in allowed]
            out["colleges_fit_stream"] = (not bad_stream, f"{bad_stream[:3]}")
        names = [c["name"].lower() for c in cols]
        out["colleges_unique"] = (len(names) == len(set(names)), f"{names}")
        if level == "12":
            out["colleges_ranked"] = (any(c.get("rankings") for c in cols), "none ranked")

    wrong_s = []
    for s in ans["scholarships"]:
        if s["categories"] and p.get("category") not in s["categories"]:
            wrong_s.append(f"{s['id']} (category)")
        if s["genders"] and gender not in s["genders"]:
            wrong_s.append(f"{s['id']} (gender)")
        if s["max_family_income_inr"] and p.get("family_income_inr", 0) > s["max_family_income_inr"]:
            wrong_s.append(f"{s['id']} (income)")
        if s["state_code"] and s["state_code"] != p["state"].upper():
            wrong_s.append(f"{s['id']} (state)")
    out["scholarships_eligible"] = (not wrong_s, f"{wrong_s}")
    got_s = {s["id"] for s in ans["scholarships"]}
    if case.get("expect_scholarships"):
        missing = set(case["expect_scholarships"]) - got_s
        out["scholarships_expected"] = (not missing, f"missing {sorted(missing)}")
    if case.get("forbid_scholarships"):
        extra = set(case["forbid_scholarships"]) & got_s
        out["scholarships_forbidden"] = (not extra, f"listed {sorted(extra)}")
    if p.get("language") == "hi":
        text = " ".join(ans["rationale"] + [ans["recommended_path"]])
        out["language"] = (any("ऀ" <= ch <= "ॿ" for ch in text), "no Hindi (Devanagari) text")
    return out


def run(base: str, only: str | None, pause: float = 0) -> list[dict]:
    cases = json.loads((HERE / "profiles.json").read_text(encoding="utf-8"))
    if only:
        cases = [c for c in cases if c["id"] == only]
    careers = {c["id"]: c["streams"] for c in _get(base, "/careers")}
    results = []
    for n, case in enumerate(cases):
        if pause and n:
            time.sleep(pause)  # stay under a free AI plan's per-minute token limit
        start = time.time()
        try:
            ans = _post(base, "/recommend", case["profile"])
            error = None
        except urllib.error.HTTPError as e:
            ans, error = None, f"HTTP {e.code}: {e.read()[:200].decode(errors='replace')}"
        except Exception as e:  # network or timeout
            ans, error = None, f"{type(e).__name__}: {e}"
        seconds = round(time.time() - start, 1)
        checks = check(case, ans, careers) if ans else {k: None for k in CHECKS} | {"answered": (False, error)}
        results.append({"id": case["id"], "about": case["about"], "seconds": seconds, "error": error,
                        "meta": ans["meta"] if ans else None,
                        "careers": [c["career_id"] for c in ans["careers"]] if ans else [],
                        "colleges": [c["name"] for c in ans["colleges"]] if ans else [],
                        "checks": {k: v for k, v in checks.items() if v is not None}})
        passed = sum(v[0] for v in checks.values() if v)
        total = sum(1 for v in checks.values() if v)
        print(f"{case['id']:24} {passed:2}/{total:<2} {seconds:5.1f}s  " + (error or ""), flush=True)
    return results


def report(results: list[dict]) -> str:
    lines = [f"# EduNiti advice evaluation", "",
             f"Run {datetime.now():%d %B %Y, %H:%M} against the live backend (real AI provider, all-India data). "
             f"{len(results)} test students; see `evaluation/profiles.json`. Students were sent one after another "
             f"without a pause, so on a free AI plan some answers wait for its per-minute limit "
             f"(run with `--pause 30` to time single answers).", ""]
    applied = sum(len(r["checks"]) for r in results)
    passed = sum(v[0] for r in results for v in r["checks"].values())
    times = [r["seconds"] for r in results if not r["error"]]
    attempts = [r["meta"]["attempts"] for r in results if r["meta"]]
    dropped = sum(len(r["meta"]["dropped_ids"]) for r in results if r["meta"])
    lines += ["## Summary", "",
              f"- **Checks passed: {passed} of {applied} ({passed / applied:.0%})**" if applied else "- No checks ran",
              f"- Students answered: {len(times)} of {len(results)}"]
    if times:
        lines.append(f"- Time per answer: median {statistics.median(times):.1f} s, slowest {max(times):.1f} s")
    if attempts:
        lines.append(f"- AI attempts per answer: average {statistics.mean(attempts):.2f} "
                     f"(1 means the first answer passed validation)")
    lines += [f"- Made-up ids removed from AI answers: {dropped}", "", "## By check", "",
              "| Check | Passed |", "|---|---|"]
    for key, label in CHECKS.items():
        vals = [r["checks"][key][0] for r in results if key in r["checks"]]
        if vals:
            lines.append(f"| {label} | {sum(vals)} / {len(vals)} |")
    lines += ["", "## By student", "", "| Student | Checks | Time | Careers | First college |", "|---|---|---|---|---|"]
    for r in results:
        ok = sum(v[0] for v in r["checks"].values())
        lines.append(f"| {r['about']} | {ok} / {len(r['checks'])} | {r['seconds']} s | "
                     f"{', '.join(r['careers'])} | {(r['colleges'] or ['-'])[0]} |")
    fails = [(r, k, v[1]) for r in results for k, v in r["checks"].items() if not v[0]]
    lines += ["", "## Failures", ""]
    lines += [f"- **{r['id']}** — {CHECKS[k]}: {detail}" for r, k, detail in fails] or ["None."]
    return "\n".join(lines) + "\n"


def main() -> None:
    ap = argparse.ArgumentParser(description="Evaluate EduNiti advice against a running backend")
    ap.add_argument("--base", default="http://127.0.0.1:8000")
    ap.add_argument("--only", help="run one test student by id")
    ap.add_argument("--pause", type=float, default=0,
                    help="seconds between students; about 30 keeps Groq's free plan from throttling, "
                         "so the times show single-student speed")
    args = ap.parse_args()
    results = run(args.base, args.only, args.pause)
    (HERE / "results.json").write_text(json.dumps(results, indent=1, ensure_ascii=False), encoding="utf-8")
    (HERE / "report.md").write_text(report(results), encoding="utf-8")
    print(f"\nreport written to {HERE / 'report.md'}")


if __name__ == "__main__":
    main()
