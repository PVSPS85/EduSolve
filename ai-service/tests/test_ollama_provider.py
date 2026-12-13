"""Unit tests for OllamaProvider, FallbackLLMProvider, and CrewAILLMAdapter."""

from unittest.mock import AsyncMock, MagicMock, patch
import httpx
import pytest
from pydantic import BaseModel

from app.agents.crew.problem_scoper.adapter import CrewAILLMAdapter
from app.config import Settings
from app.core.llm import (
    FallbackLLMProvider,
    GeminiProvider,
    LLMConfigurationError,
    LLMError,
    LLMTimeoutError,
    OllamaProvider,
    get_llm_provider,
)


class SampleSchema(BaseModel):
    summary: str
    score: int


@pytest.mark.asyncio
async def test_ollama_generate_text_success() -> None:
    provider = OllamaProvider(base_url="http://127.0.0.1:11434", model_name="llama3.2-local")
    mock_resp = MagicMock()
    mock_resp.status_code = 200
    mock_resp.json.return_value = {"message": {"content": "Concise Ollama summary"}}

    with patch("httpx.AsyncClient.post", new=AsyncMock(return_value=mock_resp)) as mock_post:
        result = await provider.generate_text(prompt="Hello", system_prompt="Be concise")

    assert result == "Concise Ollama summary"
    sent_json = mock_post.call_args.kwargs["json"]
    assert sent_json["model"] == "llama3.2-local"
    assert sent_json["stream"] is False
    assert sent_json["messages"][0]["role"] == "system"


@pytest.mark.asyncio
async def test_ollama_generate_structured_success() -> None:
    provider = OllamaProvider(base_url="http://127.0.0.1:11434", model_name="llama3.2-local")
    mock_resp = MagicMock()
    mock_resp.status_code = 200
    mock_resp.json.return_value = {"message": {"content": '{"summary": "Valid", "score": 9}'}}

    with patch("httpx.AsyncClient.post", new=AsyncMock(return_value=mock_resp)) as mock_post:
        result = await provider.generate_structured(
            prompt="Analyze",
            system_prompt="Return JSON",
            response_schema=SampleSchema,
        )

    assert isinstance(result, SampleSchema)
    assert result.summary == "Valid"
    assert result.score == 9
    assert "format" in mock_post.call_args.kwargs["json"]


@pytest.mark.asyncio
async def test_ollama_handles_model_unavailable_404() -> None:
    provider = OllamaProvider(model_name="missing-model")
    mock_resp = MagicMock()
    mock_resp.status_code = 404

    with patch("httpx.AsyncClient.post", new=AsyncMock(return_value=mock_resp)):
        with pytest.raises(LLMError, match="not available"):
            await provider.generate_text("Hi")


@pytest.mark.asyncio
async def test_ollama_handles_connect_error_and_timeout() -> None:
    provider = OllamaProvider()
    with patch(
        "httpx.AsyncClient.post",
        new=AsyncMock(side_effect=httpx.ConnectError("Connection refused")),
    ):
        with pytest.raises(LLMError, match="Unable to connect"):
            await provider.generate_text("Hi")

    with patch(
        "httpx.AsyncClient.post",
        new=AsyncMock(side_effect=httpx.ReadTimeout("Timed out")),
    ):
        with pytest.raises(LLMTimeoutError, match="timed out"):
            await provider.generate_text("Hi")


@pytest.mark.asyncio
async def test_ollama_handles_malformed_json() -> None:
    provider = OllamaProvider()
    mock_resp = MagicMock()
    mock_resp.status_code = 200
    mock_resp.json.return_value = {"message": {"content": "not valid json"}}

    with patch("httpx.AsyncClient.post", new=AsyncMock(return_value=mock_resp)):
        with pytest.raises(LLMError, match="Failed to parse structured response"):
            await provider.generate_structured("Hi", "System", SampleSchema)


def test_get_llm_provider_ollama_without_api_key() -> None:
    settings = Settings(
        APP_ENV="development",
        LLM_PROVIDER="ollama",
        LLM_MODEL="llama3.2-local",
        LLM_API_KEY=None,
        GEMINI_FALLBACK_ENABLED=False,
    )
    provider = get_llm_provider(settings)
    assert isinstance(provider, OllamaProvider)
    assert provider.model_name == "llama3.2-local"


def test_get_llm_provider_ollama_with_gemini_fallback() -> None:
    settings = Settings(
        APP_ENV="development",
        LLM_PROVIDER="ollama",
        LLM_MODEL="llama3.2-local",
        GEMINI_FALLBACK_ENABLED=True,
        GEMINI_API_KEY="test-gemini-key",
    )
    provider = get_llm_provider(settings)
    assert isinstance(provider, FallbackLLMProvider)
    assert isinstance(provider.primary, OllamaProvider)
    assert isinstance(provider.fallback, GeminiProvider)


def test_get_llm_provider_fallback_requires_key() -> None:
    settings = Settings(
        APP_ENV="development",
        LLM_PROVIDER="ollama",
        LLM_API_KEY=None,
        GEMINI_API_KEY=None,
        GEMINI_FALLBACK_ENABLED=True,
    )
    with pytest.raises(LLMConfigurationError):
        get_llm_provider(settings)


@pytest.mark.asyncio
async def test_fallback_provider_invokes_gemini_only_on_recoverable_failure() -> None:
    primary = OllamaProvider()
    fallback = GeminiProvider(api_key="test-key")

    with (
        patch.object(primary, "generate_text", new=AsyncMock(side_effect=LLMTimeoutError("timeout"))),
        patch.object(fallback, "generate_text", new=AsyncMock(return_value="Fallback OK")) as fb_mock,
    ):
        wrapper = FallbackLLMProvider(primary=primary, fallback=fallback)
        res = await wrapper.generate_text("Hello", "System")

    assert res == "Fallback OK"
    fb_mock.assert_awaited_once()


def test_crewai_adapter_calls_ollama_generate_text() -> None:
    provider = OllamaProvider()
    adapter = CrewAILLMAdapter(provider=provider, model_name="llama3.2-local")

    with patch.object(provider, "generate_text", new=AsyncMock(return_value="Agent output")) as gen_mock:
        out = adapter.call([
            {"role": "system", "content": "You are an analyst."},
            {"role": "user", "content": "Scope this problem."},
        ])

    assert out == "Agent output"
    gen_mock.assert_awaited_once()


@pytest.mark.asyncio
async def test_gemini_provider_mocked_remains_functional() -> None:
    provider = GeminiProvider(api_key="test-key", model_name="gemini-3.5-flash")
    mock_resp = MagicMock()
    mock_resp.status_code = 200
    mock_resp.json.return_value = {
        "candidates": [{"content": {"parts": [{"text": '{"summary": "Gemini OK", "score": 10}'}]}}]
    }
    with patch("httpx.AsyncClient.post", new=AsyncMock(return_value=mock_resp)):
        res = await provider.generate_structured("Prompt", "System", SampleSchema)
    assert res.summary == "Gemini OK"
    assert res.score == 10
