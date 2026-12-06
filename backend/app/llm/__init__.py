"""AI model access: one client for Ollama, Groq, Gemini and OpenRouter."""
from .client import LLMClient, LLMError, LLMResult, ProviderError, build_providers

__all__ = ["LLMClient", "LLMError", "LLMResult", "ProviderError", "build_providers"]
