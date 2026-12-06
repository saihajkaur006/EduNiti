"""The RIASEC interest quiz: 30 statements, scored by plain code (no AI).

RIASEC (Holland's theory) sorts interests into six types: Realistic, Investigative,
Artistic, Social, Enterprising, Conventional. A student's three strongest types form
their "Holland code" (e.g. "IRC"), which we match against each career's code.
The questions are our own wording, in data/quiz/riasec.json.
"""
import json
from functools import lru_cache
from pathlib import Path

from ..schemas import RIASEC, AptitudeScores, QuizOut, QuizQuestion, QuizResult, RiasecType

MIN_ANSWERS = 24  # out of 30: a few can be skipped

# How much each type points towards each Class 11 stream.
STREAM_WEIGHTS = {
    "R": {"vocational": 1.0, "science": 0.5},
    "I": {"science": 1.0},
    "A": {"arts": 1.0},
    "S": {"arts": 0.7, "science": 0.3},
    "E": {"commerce": 1.0, "arts": 0.3},
    "C": {"commerce": 1.0},
}


class QuizError(ValueError):
    pass


@lru_cache
def load_quiz(path: Path) -> dict:
    data = json.loads(path.read_text(encoding="utf-8"))
    types = {q["type"] for q in data["questions"]}
    if types != set(RIASEC):
        raise ValueError(f"quiz file must cover all six types, has {sorted(types)}")
    return data


def quiz_out(path: Path, lang: str = "en") -> QuizOut:
    data = load_quiz(path)
    hi = lang == "hi"
    return QuizOut(
        instructions=data.get("instructions_hi") if hi and data.get("instructions_hi") else data["instructions"],
        scale={int(k): v for k, v in (data.get("scale_hi") if hi and data.get("scale_hi") else data["scale"]).items()},
        # The type of each question is not sent, so answers can't be steered.
        questions=[QuizQuestion(id=q["id"], text=q.get("text_hi") if hi and q.get("text_hi") else q["text"])
                   for q in data["questions"]],
    )


def score_quiz(path: Path, answers: dict[str, int]) -> QuizResult:
    data = load_quiz(path)
    type_of = {q["id"]: q["type"] for q in data["questions"]}
    unknown = sorted(set(answers) - set(type_of))
    if unknown:
        raise QuizError(f"unknown question ids: {unknown}")
    if len(answers) < MIN_ANSWERS:
        raise QuizError(f"please answer at least {MIN_ANSWERS} of {len(type_of)} questions (got {len(answers)})")

    by_type: dict[str, list[int]] = {t: [] for t in RIASEC}
    for qid, value in answers.items():
        by_type[type_of[qid]].append(value)
    missing = [t for t, vals in by_type.items() if not vals]
    if missing:
        raise QuizError(f"answer at least one question for every type (missing {missing})")

    # Average of 1-5 answers -> 0-100.
    scores = {t: round((sum(v) / len(v) - 1) / 4 * 100, 1) for t, v in by_type.items()}
    order = sorted(RIASEC, key=lambda t: (-scores[t], RIASEC.index(t)))
    top3 = order[:3]

    # Weighted average per stream. A plain sum would favour streams that more types
    # point to (science gets R, I and S), so a strongly Realistic student would be told
    # "science" instead of "vocational".
    totals: dict[str, float] = {}
    weights: dict[str, float] = {}
    for t, s in scores.items():
        for stream, w in STREAM_WEIGHTS[t].items():
            totals[stream] = totals.get(stream, 0) + w * s
            weights[stream] = weights.get(stream, 0) + w
    stream_scores = {k: totals[k] / weights[k] for k in totals}
    streams = sorted(stream_scores, key=lambda k: -stream_scores[k])[:2]

    return QuizResult(
        scores=scores,
        top_code="".join(top3),
        top_types=[RiasecType(code=t, name=data["types"][t]["name"],
                              description=data["types"][t]["description"], score=scores[t]) for t in top3],
        aptitude=AptitudeScores.from_riasec(scores),
        suggested_streams=streams,
        answered=len(answers),
    )
