"""LLM provider dependency factory."""

from fastapi import Depends
from app.config import Settings, get_settings
from .base import BaseLLMProvider, LLMConfigurationError, logger
from .gemini import GeminiProvider, OpenAIProvider
from .mock import MockLLMProvider
from .ollama import FallbackLLMProvider, OllamaProvider


def get_llm_provider(settings: Settings = Depends(get_settings)) -> BaseLLMProvider:
    """Dependency provider factory that returns the configured LLM client."""
    provider_name = (settings.LLM_PROVIDER or "").lower().strip()

    if provider_name == "mock" or settings.APP_ENV == "testing":
        return MockLLMProvider()

    if provider_name == "ollama":
        ollama_provider = OllamaProvider(
            base_url=settings.OLLAMA_BASE_URL,
            model_name=settings.LLM_MODEL or "llama3.2-local",
            timeout_seconds=settings.OLLAMA_TIMEOUT_SECONDS,
        )
        if settings.GEMINI_FALLBACK_ENABLED:
            gemini_key = settings.GEMINI_API_KEY or settings.LLM_API_KEY
            if not gemini_key:
                raise LLMConfigurationError(
                    "GEMINI_FALLBACK_ENABLED is true, but no Gemini API key is configured."
                )
            gemini_fallback = GeminiProvider(
                api_key=gemini_key,
                model_name=settings.GEMINI_MODEL,
            )
            return FallbackLLMProvider(
                primary=ollama_provider,
                fallback=gemini_fallback,
                primary_name="ollama",
                fallback_name="gemini",
            )
        return ollama_provider

    if not provider_name or not settings.LLM_API_KEY:
        raise LLMConfigurationError(
            "LLM provider and API key must be configured in environment variables."
        )

    if provider_name in ("gemini", "google"):
        return GeminiProvider(
            api_key=settings.LLM_API_KEY,
            model_name=settings.LLM_MODEL or "gemini-2.5-flash",
        )
    elif provider_name in ("openai", "gpt"):
        return OpenAIProvider(
            api_key=settings.LLM_API_KEY,
            model_name=settings.LLM_MODEL or "gpt-4o-mini",
        )
    else:
        raise LLMConfigurationError(f"Unsupported LLM provider: '{settings.LLM_PROVIDER}'.")
