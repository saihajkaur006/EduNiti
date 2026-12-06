import pytest

from app.config import Settings
from app.llm import LLMClient, LLMError, ProviderError, build_providers
from app.llm.client import parse_json_object
from app.schemas import AIRecommendation
from conftest import FakeProvider, ai_answer

MESSAGES = [{"role": "user", "content": "hi"}]


def test_parse_json_handles_code_fences_and_extra_text():
    assert parse_json_object('```json\n{"a": 1}\n```') == {"a": 1}
    assert parse_json_object('Sure! Here it is: {"a": {"b": 2}} Hope this helps') == {"a": {"b": 2}}
    with pytest.raises(ValueError):
        parse_json_object("no json here")


def test_invalid_answer_is_retried_with_the_problem_explained():
    provider = FakeProvider(["not json at all", ai_answer()])
    result = LLMClient([provider], max_attempts=2).generate(MESSAGES, AIRecommendation)

    assert result.attempts == 2
    assert result.data.recommended_path == "B.Com"
    retry_messages = provider.calls[1]
    assert retry_messages[-1]["role"] == "user"
    assert "not valid" in retry_messages[-1]["content"]


def test_answer_missing_fields_fails_validation_and_retries():
    incomplete = '{"recommended_path": "B.Com", "confidence": 0.5}'
    provider = FakeProvider([incomplete, ai_answer()])
    result = LLMClient([provider], max_attempts=2).generate(MESSAGES, AIRecommendation)
    assert result.attempts == 2
    assert "careers" in provider.calls[1][-1]["content"]


def test_falls_back_to_next_provider_when_one_is_down():
    down = FakeProvider([ProviderError("RateLimitError: too many requests")], name="groq")
    backup = FakeProvider([ai_answer()], name="gemini")
    result = LLMClient([down, backup]).generate(MESSAGES, AIRecommendation)
    assert result.provider == "gemini"


def test_falls_back_when_a_provider_keeps_giving_bad_answers():
    bad = FakeProvider(["{}", "{}"], name="ollama")
    good = FakeProvider([ai_answer()], name="groq")
    result = LLMClient([bad, good], max_attempts=2).generate(MESSAGES, AIRecommendation)
    assert result.provider == "groq"
    assert len(bad.calls) == 2


def test_error_when_every_provider_fails():
    with pytest.raises(LLMError, match="No AI provider returned a valid answer"):
        LLMClient([FakeProvider(["{}", "{}"])]).generate(MESSAGES, AIRecommendation)


def test_error_when_no_provider_configured():
    with pytest.raises(LLMError, match="No AI provider is configured"):
        LLMClient([]).generate(MESSAGES, AIRecommendation)


def test_build_providers_skips_providers_without_keys():
    settings = Settings(_env_file=None, llm_providers="groq, ollama", groq_api_key="")
    names = [p.name for p in build_providers(settings)]
    assert names == ["ollama"]


def test_openrouter_accepts_several_models():
    settings = Settings(_env_file=None, llm_providers="openrouter", openrouter_api_key="k",
                        openrouter_model="a/first:free, b/second:free")
    [provider] = build_providers(settings)
    assert provider.model == "a/first:free"
    assert provider.fallback_models == ["b/second:free"]


def test_build_providers_rejects_unknown_names():
    with pytest.raises(ValueError, match="Unknown AI provider"):
        build_providers(Settings(_env_file=None, llm_providers="chatgpt"))
