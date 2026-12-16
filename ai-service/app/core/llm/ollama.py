"""Local Ollama and fallback LLM providers."""

import json
import logging
from abc import ABC, abstractmethod
from typing import Any, Dict, Optional, Type, TypeVar
import httpx
from pydantic import BaseModel, ValidationError
from fastapi import Depends

from app.config import Settings, get_settings
from app.core.security import AppException

logger = logging.getLogger("edusolve.ai")
T = TypeVar("T", bound=BaseModel)

from .base import BaseLLMProvider, LLMConfigurationError, LLMError, LLMTimeoutError


class OllamaProvider(BaseLLMProvider):
    """Local Ollama LLM provider using the /api/chat REST endpoint."""

    def __init__(
        self,
        base_url: str = "http://127.0.0.1:11434",
        model_name: str = "llama3.2-local",
        timeout_seconds: float = 60.0,
    ) -> None:
        self.base_url = (base_url or "http://127.0.0.1:11434").rstrip("/")
        self.model_name = model_name or "llama3.2-local"
        self.timeout_seconds = timeout_seconds
        self.endpoint_url = f"{self.base_url}/api/chat"

    async def _post_chat(self, payload: Dict[str, Any]) -> str:
        """Send a chat request to local Ollama and extract assistant message content."""
        try:
            async with httpx.AsyncClient(timeout=self.timeout_seconds) as client:
                response = await client.post(self.endpoint_url, json=payload)

                if response.status_code == 404:
                    raise LLMError(
                        f"Ollama model '{self.model_name}' is not available on the local server."
                    )
                if response.status_code >= 400:
                    raise LLMError(f"Upstream Ollama API error ({response.status_code}).")

                data = response.json()
                raw_text = (data.get("message") or {}).get("content", "")
                if not isinstance(raw_text, str) or not raw_text.strip():
                    raise LLMError("Ollama API returned an empty response.")

                logger.info(
                    "LLM inference completed",
                    extra={"provider": "ollama", "model": self.model_name},
                )
                return raw_text

        except httpx.TimeoutException as exc:
            raise LLMTimeoutError("Local Ollama request timed out.") from exc
        except httpx.ConnectError as exc:
            raise LLMError(
                "Unable to connect to local Ollama service. Ensure Ollama is running."
            ) from exc
        except httpx.RequestError as exc:
            raise LLMError(
                f"Network error communicating with Ollama API: {type(exc).__name__}"
            ) from exc
        except ValueError as exc:
            raise LLMError("Failed to decode JSON response from Ollama API.") from exc

    @staticmethod
    def _build_messages(prompt: str, system_prompt: str = "") -> list[Dict[str, str]]:
        messages: list[Dict[str, str]] = []
        if system_prompt and system_prompt.strip():
            messages.append({"role": "system", "content": system_prompt.strip()})
        messages.append({"role": "user", "content": prompt})
        return messages

    @staticmethod
    def _strip_json_fences(raw_text: str) -> str:
        cleaned = raw_text.strip()
        if cleaned.startswith("```"):
            lines = cleaned.splitlines()
            if lines and lines[0].startswith("```"):
                lines = lines[1:]
            if lines and lines[-1].strip() == "```":
                lines = lines[:-1]
            cleaned = "\n".join(lines).strip()
        return cleaned

    async def generate_text(self, prompt: str, system_prompt: str = "") -> str:
        """Execute plain-text LLM inference via local Ollama."""
        payload: Dict[str, Any] = {
            "model": self.model_name,
            "stream": False,
            "messages": self._build_messages(prompt, system_prompt),
            "options": {"temperature": 0.2},
        }
        return await self._post_chat(payload)

    async def generate_structured(
        self,
        prompt: str,
        system_prompt: str,
        response_schema: Type[T],
    ) -> T:
        """Execute structured JSON inference via Ollama JSON schema format."""
        schema_json = response_schema.model_json_schema()
        payload: Dict[str, Any] = {
            "model": self.model_name,
            "stream": False,
            "format": schema_json,
            "messages": self._build_messages(prompt, system_prompt),
            "options": {"temperature": 0.1},
        }

        raw_text = await self._post_chat(payload)
        try:
            parsed_json = json.loads(self._strip_json_fences(raw_text))
            return response_schema.model_validate(parsed_json)
        except (json.JSONDecodeError, ValidationError) as exc:
            raise LLMError("Failed to parse structured response from Ollama API.") from exc


class FallbackLLMProvider(BaseLLMProvider):
    """Primary provider with explicit secondary fallback on recoverable failures."""

    def __init__(
        self,
        primary: BaseLLMProvider,
        fallback: BaseLLMProvider,
        primary_name: str = "ollama",
        fallback_name: str = "gemini",
    ) -> None:
        self.primary = primary
        self.fallback = fallback
        self.primary_name = primary_name
        self.fallback_name = fallback_name

    async def generate_text(self, prompt: str, system_prompt: str = "") -> str:
        try:
            return await self.primary.generate_text(prompt=prompt, system_prompt=system_prompt)
        except (LLMError, LLMTimeoutError) as exc:
            logger.warning(
                "Primary LLM provider failed; invoking configured fallback",
                extra={
                    "primary_provider": self.primary_name,
                    "fallback_provider": self.fallback_name,
                    "error_type": type(exc).__name__,
                },
            )
            return await self.fallback.generate_text(prompt=prompt, system_prompt=system_prompt)

    async def generate_structured(
        self,
        prompt: str,
        system_prompt: str,
        response_schema: Type[T],
    ) -> T:
        try:
            return await self.primary.generate_structured(
                prompt=prompt,
                system_prompt=system_prompt,
                response_schema=response_schema,
            )
        except (LLMError, LLMTimeoutError) as exc:
            logger.warning(
                "Primary LLM provider failed; invoking configured fallback",
                extra={
                    "primary_provider": self.primary_name,
                    "fallback_provider": self.fallback_name,
                    "error_type": type(exc).__name__,
                },
            )
            return await self.fallback.generate_structured(
                prompt=prompt,
                system_prompt=system_prompt,
                response_schema=response_schema,
            )


