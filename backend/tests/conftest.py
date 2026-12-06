"""Shared test setup: an in-memory database, a fake AI and a fake embedder, so tests need
no model, no internet and no API keys."""
import json
import re
import zlib

import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.llm import LLMClient, ProviderError
from app.main import create_app


class FakeProvider:
    """Returns prepared replies in order and records every request it receives."""

    def __init__(self, replies, name="fake", model="fake-model"):
        self.replies = list(replies)
        self.name = name
        self.model = model
        self.calls: list[list[dict]] = []

    def complete(self, messages, json_mode):
        self.calls.append(messages)
        reply = self.replies.pop(0)
        if isinstance(reply, Exception):
            raise reply
        return reply

    def prompt_text(self) -> str:
        return "\n".join(m["content"] for call in self.calls for m in call)


class FakeEmbedder:
    """Bag-of-words vectors: texts sharing words get similar vectors. Deterministic."""

    name = "fake"
    model = "fake-embed"

    def __init__(self, fail: bool = False, dim: int = 64):
        self.fail = fail
        self.dim = dim
        self.calls = 0

    def embed(self, texts):
        self.calls += 1
        if self.fail:
            raise ProviderError("fake embedder is down")
        vectors = []
        for t in texts:
            v = [0.0] * self.dim
            for w in re.findall(r"[a-z]+", t.lower()):
                if len(w) > 2:
                    v[zlib.crc32(w.encode()) % self.dim] += 1
            vectors.append(v)
        return vectors


def ai_answer(college_ids=("gdc-baramulla",), exam_ids=("cuet-ug",),
              career_ids=("chartered-accountant", "financial-analyst"), **overrides) -> str:
    careers = [
        {"career_id": cid, "fit_reason": "Fits the student",
         "roadmap": [{"title": "Step 1", "detail": "Do the first thing"}],
         "exam_ids": list(exam_ids) if i == 0 else [], "starter_roles": ["Trainee"]}
        for i, cid in enumerate(career_ids)
    ]
    answer = {
        "recommended_path": "B.Com",
        "confidence": 0.8,
        "rationale": ["Strong in accounts", "Interested in finance"],
        "careers": careers,
        "college_ids": list(college_ids),
        "next_steps_2_weeks": ["Shortlist colleges"],
        "next_steps_3_months": ["Prepare for CUET"],
    }
    answer.update(overrides)
    return json.dumps(answer)


def chat_answer(source_ids=(), answer="Here is what I found.", follow_ups=("What are the deadlines?",)) -> str:
    return json.dumps({"answer": answer, "source_ids": list(source_ids), "follow_up_questions": list(follow_ups)})


@pytest.fixture
def make_client():
    """make_client([provider, ...], embedder=None) -> TestClient with sample data loaded."""
    def _make(providers=(), embedder=None):
        settings = Settings(_env_file=None, database_url="sqlite://", auto_seed=True,
                            llm_providers="", recommend_cache_size=16)
        app = create_app(settings, llm=LLMClient(list(providers), max_attempts=2), embedder=embedder)
        return TestClient(app)
    return _make


@pytest.fixture
def profile():
    return {
        "class_level": "12",
        "state": "jk",
        "district": "Baramulla",
        "interests": ["finance", "business"],
        "aptitude": {"analytical": 8, "creative": 4, "people": 6, "practical": 5},
        "current_stream": "commerce",
        "marks": {"Accounts": 80, "Business Studies": 78, "Economics": 74},
    }


__all__ = ["FakeProvider", "FakeEmbedder", "ai_answer", "chat_answer", "ProviderError"]
