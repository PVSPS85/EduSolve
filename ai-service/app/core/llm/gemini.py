"""Gemini and OpenAI-compatible LLM providers."""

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


class GeminiProvider(BaseLLMProvider):
    """Google Gemini LLM provider implementation using direct REST API."""

    def __init__(self, api_key: str, model_name: str = "gemini-2.5-flash", timeout_seconds: float = 45.0) -> None:
        self.api_key = api_key
        self.model_name = model_name or "gemini-2.5-flash"
        self.timeout_seconds = timeout_seconds
        self.endpoint_url = (
            f"https://generativelanguage.googleapis.com/v1beta/models/{self.model_name}:generateContent"
        )

    async def _post_generate_content(self, payload: Dict[str, Any]) -> str:
        """Send a generateContent request to Gemini and extract the primary text candidate."""
        headers = {
            "Content-Type": "application/json",
            "x-goog-api-key": self.api_key,
        }

        try:
            async with httpx.AsyncClient(timeout=self.timeout_seconds) as client:
                response = await client.post(self.endpoint_url, json=payload, headers=headers)

                if response.status_code == 429:
                    raise AppException(
                        status_code=429,
                        code="RATE_LIMITED",
                        message="AI service rate limit exceeded with the upstream provider.",
                    )
                if response.status_code >= 400:
                    raise LLMError(f"Upstream Gemini API error ({response.status_code}).")

                data = response.json()
                candidates = data.get("candidates") or []
                if not candidates:
                    raise LLMError("Gemini API returned no candidates.")

                parts = (candidates[0].get("content") or {}).get("parts") or []
                raw_text = "".join(
                    part.get("text", "") for part in parts if isinstance(part, dict)
                )
                if not raw_text.strip():
                    raise LLMError("Gemini API returned an empty response.")

                return raw_text

        except httpx.TimeoutException as exc:
            raise LLMTimeoutError("Gemini API request timed out.") from exc
        except ValueError as exc:
            raise LLMError("Failed to decode JSON response from Gemini API.") from exc
        except httpx.RequestError as exc:
            raise LLMError(f"Network error communicating with Gemini API: {type(exc).__name__}") from exc

    async def generate_text(self, prompt: str, system_prompt: str = "") -> str:
        """Execute plain-text LLM inference via the Gemini REST API."""
        payload: Dict[str, Any] = {
            "contents": [
                {
                    "role": "user",
                    "parts": [{"text": prompt}],
                }
            ],
            "generationConfig": {
                "temperature": 0.2,
            },
        }
        if system_prompt and system_prompt.strip():
            payload["system_instruction"] = {
                "parts": [{"text": system_prompt}],
            }

        return await self._post_generate_content(payload)

    @classmethod
    def _sanitize_gemini_schema(cls, node: Any) -> Any:
        """Strip JSON Schema keywords unsupported by Gemini v1beta response_schema (e.g. additionalProperties)."""
        if isinstance(node, dict):
            return {
                k: cls._sanitize_gemini_schema(v)
                for k, v in node.items()
                if k not in ("additionalProperties", "$schema")
            }
        if isinstance(node, list):
            return [cls._sanitize_gemini_schema(item) for item in node]
        return node

    async def generate_structured(
        self,
        prompt: str,
        system_prompt: str,
        response_schema: Type[T],
    ) -> T:
        schema_json = self._sanitize_gemini_schema(response_schema.model_json_schema())

        payload: Dict[str, Any] = {
            "system_instruction": {
                "parts": [{"text": system_prompt}]
            },
            "contents": [
                {
                    "role": "user",
                    "parts": [{"text": prompt}]
                }
            ],
            "generationConfig": {
                "response_mime_type": "application/json",
                "response_schema": schema_json,
                "temperature": 0.2,
            },
        }

        raw_text = await self._post_generate_content(payload)
        try:
            parsed_json = json.loads(raw_text)
            return response_schema.model_validate(parsed_json)
        except (json.JSONDecodeError, ValidationError) as exc:
            raise LLMError("Failed to parse structured response from Gemini API.") from exc


class OpenAIProvider(BaseLLMProvider):
    """OpenAI compatible LLM provider implementation."""

    def __init__(self, api_key: str, model_name: str = "gpt-4o-mini", timeout_seconds: float = 20.0) -> None:
        self.api_key = api_key
        self.model_name = model_name or "gpt-4o-mini"
        self.timeout_seconds = timeout_seconds
        self.endpoint_url = "https://api.openai.com/v1/chat/completions"

    async def generate_structured(
        self,
        prompt: str,
        system_prompt: str,
        response_schema: Type[T],
    ) -> T:
        schema_json = response_schema.model_json_schema()

        payload: Dict[str, Any] = {
            "model": self.model_name,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": prompt},
            ],
            "response_format": {
                "type": "json_schema",
                "json_schema": {
                    "name": response_schema.__name__,
                    "strict": True,
                    "schema": schema_json,
                },
            },
            "temperature": 0.2,
        }

        headers = {
            "Content-Type": "application/json",
            "Authorization": f"Bearer {self.api_key}",
        }

        try:
            async with httpx.AsyncClient(timeout=self.timeout_seconds) as client:
                response = await client.post(self.endpoint_url, json=payload, headers=headers)

                if response.status_code == 429:
                    raise AppException(
                        status_code=429,
                        code="RATE_LIMITED",
                        message="AI service rate limit exceeded with the upstream provider.",
                    )
                if response.status_code >= 400:
                    raise LLMError(f"Upstream OpenAI API error ({response.status_code}).")

                data = response.json()
                raw_text = data.get("choices", [{}])[0].get("message", {}).get("content", "")
                parsed_json = json.loads(raw_text)
                return response_schema.model_validate(parsed_json)

        except httpx.TimeoutException as exc:
            raise LLMTimeoutError("OpenAI API request timed out.") from exc
        except (json.JSONDecodeError, ValidationError) as exc:
            raise LLMError("Failed to parse structured response from OpenAI API.") from exc
        except httpx.RequestError as exc:
            raise LLMError(f"Network error communicating with OpenAI API: {str(exc)}") from exc


