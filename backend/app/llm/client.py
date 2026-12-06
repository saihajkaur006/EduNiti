"""Talks to AI models and makes sure their answers have the right shape.

All four providers accept the same OpenAI-style chat request, so one class
covers them; only the address, key and model name differ. Providers are tried
in order: if one is down, rate-limited or keeps giving broken answers, the next
one is used.
"""
import json
import logging
import re
from dataclasses import dataclass, field
from typing import Generic, Protocol, TypeVar

import openai
from pydantic import BaseModel, ValidationError

from ..config import Settings

log = logging.getLogger(__name__)
T = TypeVar("T", bound=BaseModel)


class ProviderError(Exception):
    """A provider could not answer (down, timeout, rate limit, bad key...)."""


class LLMError(Exception):
    """No provider produced a valid answer."""


class ChatProvider(Protocol):
    name: str
    model: str

    def complete(self, messages: list[dict], json_mode: bool) -> str: ...


@dataclass
class OpenAICompatibleProvider:
    name: str
    model: str
    base_url: str
    api_key: str
    json_mode_supported: bool = True
    timeout: float = 120
    temperature: float = 0.2
    max_tokens: int | None = None
    reasoning_effort: str | None = None  # only sent to models that reason (gpt-oss)
    fallback_models: list[str] = field(default_factory=list)  # OpenRouter: tried if `model` is busy
    _client: openai.OpenAI = field(init=False, repr=False)

    def __post_init__(self) -> None:
        self._client = openai.OpenAI(
            # No automatic retry: on a rate limit the SDK would sleep; moving on to the next
            # provider in LLM_PROVIDERS is faster for the student.
            base_url=self.base_url, api_key=self.api_key, timeout=self.timeout, max_retries=0
        )

    def complete(self, messages: list[dict], json_mode: bool) -> str:
        kwargs: dict = {}
        if json_mode and self.json_mode_supported:
            kwargs["response_format"] = {"type": "json_object"}
        if self.max_tokens:
            kwargs["max_tokens"] = self.max_tokens
        if self.reasoning_effort and "gpt-oss" in self.model:
            # gpt-oss "thinks" before answering; brief thinking is enough for this task and
            # avoids the occasional 20+ second answer.
            kwargs["reasoning_effort"] = self.reasoning_effort
        if self.fallback_models:
            # OpenRouter's own routing: if the first model is rate-limited it tries the next.
            kwargs["extra_body"] = {"models": [self.model, *self.fallback_models]}
        try:
            resp = self._client.chat.completions.create(
                model=self.model, messages=messages, temperature=self.temperature, **kwargs
            )
        except openai.OpenAIError as e:
            raise ProviderError(f"{type(e).__name__}: {e}") from e
        return resp.choices[0].message.content or ""


# name -> (address, needs a key, supports JSON mode)
PROVIDERS = {
    "ollama": ("ollama_base_url", False, True),
    "groq": ("https://api.groq.com/openai/v1", True, True),
    "gemini": ("https://generativelanguage.googleapis.com/v1beta/openai/", True, True),
    "openrouter": ("https://openrouter.ai/api/v1", True, False),
}


def build_providers(settings: Settings) -> list[ChatProvider]:
    """Create the providers listed in LLM_PROVIDERS, skipping any without a key."""
    providers: list[ChatProvider] = []
    for name in settings.provider_order:
        if name not in PROVIDERS:
            raise ValueError(f"Unknown AI provider {name!r}. Use: {', '.join(PROVIDERS)}")
        base_url, needs_key, json_mode = PROVIDERS[name]
        if name == "ollama":
            base_url = settings.ollama_base_url
        key = getattr(settings, f"{name}_api_key", "") or "not-needed"
        models = [m.strip() for m in getattr(settings, f"{name}_model").split(",") if m.strip()]
        if needs_key and key == "not-needed":
            log.warning("Skipping AI provider %s: %s_API_KEY is not set", name, name.upper())
            continue
        if not models:
            log.warning("Skipping AI provider %s: %s_MODEL is not set", name, name.upper())
            continue
        providers.append(OpenAICompatibleProvider(
            name=name, model=models[0], base_url=base_url, api_key=key,
            json_mode_supported=json_mode, timeout=settings.llm_timeout_seconds,
            temperature=settings.llm_temperature, max_tokens=settings.llm_max_tokens,
            reasoning_effort=settings.llm_reasoning_effort or None,
            fallback_models=models[1:] if name == "openrouter" else [],
        ))
    return providers


def parse_json_object(text: str) -> dict:
    """Pull the JSON object out of a reply, even if wrapped in ``` fences or extra words."""
    text = re.sub(r"^```(?:json)?\s*|\s*```$", "", (text or "").strip())
    start = text.find("{")
    if start == -1:
        raise ValueError("the reply contains no JSON object")
    obj, _ = json.JSONDecoder().raw_decode(text[start:])
    if not isinstance(obj, dict):
        raise ValueError("the reply is not a JSON object")
    return obj


def _describe_problem(error: Exception) -> str:
    if isinstance(error, ValidationError):
        parts = [
            f"{'.'.join(str(p) for p in e['loc']) or 'answer'}: {e['msg']}"
            for e in error.errors()[:8]
        ]
        return "; ".join(parts)
    return str(error)


@dataclass
class LLMResult(Generic[T]):
    data: T
    provider: str
    model: str
    attempts: int


class LLMClient:
    def __init__(self, providers: list[ChatProvider], max_attempts: int = 2):
        self.providers = providers
        self.max_attempts = max(1, max_attempts)

    def describe(self) -> list[dict]:
        return [{"provider": p.name, "model": p.model} for p in self.providers]

    def generate(self, messages: list[dict], schema: type[T], context: dict | None = None) -> LLMResult[T]:
        """Ask providers in order until one returns an answer that passes `schema`.

        `context` is passed to Pydantic validators, e.g. the ids the AI is allowed to use,
        so an answer with an unknown id is retried with the problem explained.
        """
        if not self.providers:
            raise LLMError(
                "No AI provider is configured. Set LLM_PROVIDERS (and its API key) in backend/.env."
            )
        problems: list[str] = []
        for provider in self.providers:
            convo = list(messages)
            for attempt in range(1, self.max_attempts + 1):
                try:
                    raw = provider.complete(convo, json_mode=True)
                except ProviderError as e:
                    log.warning("AI provider %s failed: %s", provider.name, e)
                    problems.append(f"{provider.name}: unavailable ({e})")
                    break  # move on to the next provider
                try:
                    data = schema.model_validate(parse_json_object(raw), context=context)
                except ValueError as e:  # includes JSON and validation errors
                    problem = _describe_problem(e)
                    log.info("AI provider %s attempt %d gave an invalid answer: %s",
                             provider.name, attempt, problem)
                    problems.append(f"{provider.name} attempt {attempt}: invalid answer")
                    convo = convo + [
                        {"role": "assistant", "content": raw},
                        {"role": "user", "content": (
                            f"Your answer was not valid. Problems: {problem}. "
                            "Reply again with only the corrected JSON object in the same format."
                        )},
                    ]
                    continue
                return LLMResult(data=data, provider=provider.name, model=provider.model, attempts=attempt)
        raise LLMError("No AI provider returned a valid answer. " + "; ".join(problems))
