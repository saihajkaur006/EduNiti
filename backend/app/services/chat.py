"""Chat over our own data (RAG: retrieval-augmented generation).

1. Retrieve: search the documents table for the texts closest to the question.
2. Augment: put those texts into the prompt as SOURCES, each with an id.
3. Generate: the AI answers only from the sources and lists the ids it used.
Any source id the AI did not receive is removed, like in /recommend.
"""
import logging
import re

from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from ..llm import LLMClient, LLMError
from ..llm.embeddings import Embedder
from ..llm.prompts import build_chat_messages
from ..schemas import AIChatAnswer, ChatMeta, ChatRequest, ChatResponse, ChatSource
from . import search

TOP_K = 6
NO_RESULTS = {
    "en": "I couldn't find anything about that in EduNiti's data yet. Please check the official website "
          "of the college, exam or scholarship.",
    "hi": "मुझे EduNiti के डेटा में इसके बारे में अभी कुछ नहीं मिला। कृपया कॉलेज, परीक्षा या छात्रवृत्ति की "
          "आधिकारिक वेबसाइट देखें।",
}
DISCLAIMER = "Answers come only from EduNiti's data. Always confirm dates and eligibility on the official website."


log = logging.getLogger(__name__)


class EnglishQuery(BaseModel):
    """A question in Hindi (or Hinglish script), rewritten as English search words."""
    query: str = Field(min_length=1, max_length=200)


def translate_prompt(question: str) -> list[dict]:
    return [
        {"role": "system", "content": "Rewrite the student's question as a short English search query. "
                                      "Keep place names, spelled the usual English way. "
                                      'Reply with JSON only: {"query": "..."}'},
        {"role": "user", "content": question},
    ]


class ChatService:
    def __init__(self, llm: LLMClient, embedder: Embedder | None):
        self.llm = llm
        self.embedder = embedder

    def answer(self, session: Session, req: ChatRequest) -> ChatResponse:
        docs, method = search.search(session, req.question, self.embedder, state=req.state, k=TOP_K)
        if not docs and re.search(r"[^\x00-\x7f]", req.question):
            # Keyword search only knows English words; vector search (when available) handles
            # Hindi itself. Without it, search again with the question in English.
            try:
                english = self.llm.generate(translate_prompt(req.question), EnglishQuery).data.query
                docs, method = search.search(session, english, self.embedder, state=req.state, k=TOP_K)
            except LLMError as e:
                log.warning("Could not translate the question for search: %s", e)
        if not docs:
            return ChatResponse(answer=NO_RESULTS[req.language], sources=[], follow_up_questions=[],
                                disclaimers=[DISCLAIMER],
                                meta=ChatMeta(provider=None, model=None, attempts=0, search="none"))

        sources = [{"id": d.id, "title": d.title, "text": d.text} for d in docs]
        messages = build_chat_messages(req.question, sources, [h.model_dump() for h in req.history], req.language)
        result = self.llm.generate(messages, AIChatAnswer)

        by_id = {d.id: d for d in docs}
        used, dropped = [], []
        for sid in dict.fromkeys(s.strip() for s in result.data.source_ids if s.strip()):
            (used if sid in by_id else dropped).append(sid)

        return ChatResponse(
            answer=result.data.answer,
            sources=[ChatSource(id=s, kind=by_id[s].kind, title=by_id[s].title, url=by_id[s].url) for s in used],
            follow_up_questions=result.data.follow_up_questions,
            disclaimers=[DISCLAIMER],
            meta=ChatMeta(provider=result.provider, model=result.model, attempts=result.attempts,
                          search=method, dropped_ids=dropped),
        )
