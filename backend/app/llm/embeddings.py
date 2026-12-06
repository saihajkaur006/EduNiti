"""Turns text into embedding vectors (768 numbers that capture meaning).

Texts with similar meaning get similar vectors, so "scholarship for girls" can find the
Pragati scheme even though the words differ. Uses the same OpenAI-style API as the chat
models: Gemini (free tier) or a local Ollama model.
"""
import logging
import re
import time
from collections import deque
from dataclasses import dataclass, field
from typing import Callable, Protocol

import openai

from ..config import Settings
from ..vector import EMBEDDING_DIM
from .client import ProviderError

log = logging.getLogger(__name__)
BATCH_SIZE = 64
RATE_LIMIT_RETRIES = 8  # for the background job that embeds the whole index
QUERY_TIMEOUT_SECONDS = 8
QUOTA_PAUSE_SECONDS = 600  # after a 429 on a question, use keyword search for 10 minutes


class Embedder(Protocol):
    name: str
    model: str

    def embed(self, texts: list[str]) -> list[list[float]]: ...


@dataclass
class OpenAICompatibleEmbedder:
    name: str
    model: str
    base_url: str
    api_key: str
    send_dimensions: bool = True
    dim: int = EMBEDDING_DIM
    timeout: float = 60
    per_minute: int | None = None  # texts allowed per minute (Gemini free tier: 100)
    sleep: Callable[[float], None] = field(default=time.sleep, repr=False)
    clock: Callable[[], float] = field(default=time.monotonic, repr=False)
    _client: openai.OpenAI = field(init=False, repr=False)
    _sent: deque = field(init=False, repr=False, default_factory=deque)
    _paused_until: float = field(init=False, repr=False, default=0.0)

    def __post_init__(self) -> None:
        self._client = openai.OpenAI(base_url=self.base_url, api_key=self.api_key,
                                     timeout=self.timeout, max_retries=1)
        # For questions: a short timeout and no automatic retries.
        self._quick = openai.OpenAI(base_url=self.base_url, api_key=self.api_key,
                                    timeout=QUERY_TIMEOUT_SECONDS, max_retries=0)

    def _pace(self, n: int) -> None:
        """Wait until sending n more texts keeps us within per_minute over the last 60 seconds."""
        if not self.per_minute:
            return
        while True:
            now = self.clock()
            while self._sent and now - self._sent[0][0] >= 60:
                self._sent.popleft()
            if sum(k for _, k in self._sent) + n <= self.per_minute or not self._sent:
                self._sent.append((now, n))
                return
            self.sleep(60 - (now - self._sent[0][0]) + 0.5)

    def _create(self, batch: list[str], **kwargs):
        for attempt in range(RATE_LIMIT_RETRIES + 1):
            self._pace(len(batch))
            try:
                return self._client.embeddings.create(model=self.model, input=batch, **kwargs)
            except openai.RateLimitError as e:
                if attempt == RATE_LIMIT_RETRIES:
                    raise ProviderError(f"RateLimitError: {e}") from e
                found = re.search(r"retry in ([\d.]+)s", str(e))
                wait = float(found.group(1)) + 1 if found else 60.0
                log.info("Embedding rate limit reached; waiting %.0f s", wait)
                self.sleep(wait)
            except openai.OpenAIError as e:
                raise ProviderError(f"{type(e).__name__}: {e}") from e

    def embed(self, texts: list[str]) -> list[list[float]]:
        vectors: list[list[float]] = []
        size = min(BATCH_SIZE, self.per_minute or BATCH_SIZE)
        for start in range(0, len(texts), size):
            batch = texts[start:start + size]
            kwargs = {"dimensions": self.dim} if self.send_dimensions else {}
            resp = self._create(batch, **kwargs)
            for item in resp.data:
                if len(item.embedding) != self.dim:
                    raise ProviderError(f"{self.model} returned {len(item.embedding)} numbers, expected {self.dim}")
                vectors.append([float(x) for x in item.embedding])
        return vectors

    def embed_query(self, text: str) -> list[float]:
        """One question from a student: never wait. If the provider is out of quota, say so at
        once (the chat then uses keyword search) and skip it for a while instead of retrying."""
        if self.clock() < self._paused_until:
            raise ProviderError("embedding quota used up; trying again later")
        try:
            resp = self._quick.embeddings.create(model=self.model, input=[text],
                                                 **({"dimensions": self.dim} if self.send_dimensions else {}))
        except openai.RateLimitError as e:
            self._paused_until = self.clock() + QUOTA_PAUSE_SECONDS
            raise ProviderError(f"RateLimitError: {e}") from e
        except openai.OpenAIError as e:
            raise ProviderError(f"{type(e).__name__}: {e}") from e
        self._sent.append((self.clock(), 1))  # counts towards the per-minute budget
        return [float(x) for x in resp.data[0].embedding]


def build_embedder(settings: Settings) -> Embedder | None:
    provider = settings.embedding_provider.strip().lower()
    if provider in ("", "none"):
        return None
    if provider == "gemini":
        if not settings.gemini_api_key:
            log.warning("Embeddings off: GEMINI_API_KEY is not set (chat will use keyword search)")
            return None
        return OpenAICompatibleEmbedder(
            name="gemini", model=settings.embedding_model,
            base_url="https://generativelanguage.googleapis.com/v1beta/openai/",
            api_key=settings.gemini_api_key, per_minute=settings.embedding_per_minute,
        )
    if provider == "ollama":
        # nomic-embed-text produces 768 numbers and does not take a "dimensions" option.
        return OpenAICompatibleEmbedder(
            name="ollama", model=settings.embedding_model, base_url=settings.ollama_base_url,
            api_key="not-needed", send_dimensions=False,
        )
    raise ValueError(f"Unknown EMBEDDING_PROVIDER {provider!r}. Use gemini, ollama or none.")
