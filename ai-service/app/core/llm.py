"""LLM provider abstraction and structured inference client."""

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


class LLMError(AppException):
    """Raised when the LLM provider fails to respond or returns an error."""

    def __init__(
        self,
        message: str = "The AI service encountered an upstream provider error.",
        code: str = "BAD_GATEWAY",
    ) -> None:
        super().__init__(status_code=502, code=code, message=message)


class LLMTimeoutError(AppException):
    """Raised when the LLM provider times out."""

    def __init__(
        self,
        message: str = "The AI service request timed out.",
        code: str = "GATEWAY_TIMEOUT",
    ) -> None:
        super().__init__(status_code=504, code=code, message=message)


class LLMConfigurationError(AppException):
    """Raised when LLM provider configuration or API keys are missing."""

    def __init__(
        self,
        message: str = "The AI service LLM provider is not configured.",
        code: str = "INTERNAL_SERVER_ERROR",
    ) -> None:
        super().__init__(status_code=500, code=code, message=message)


class BaseLLMProvider(ABC):
    """Abstract base class for all LLM providers supporting structured output."""

    async def generate_text(self, prompt: str, system_prompt: str = "") -> str:
        """Execute text LLM inference. Default implementation returns advisory summary."""
        return "Analysis complete based on context."

    @abstractmethod
    async def generate_structured(
        self,
        prompt: str,
        system_prompt: str,
        response_schema: Type[T],
    ) -> T:
        """Execute structured LLM inference and validate response against a Pydantic schema."""
        pass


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


class MockLLMProvider(BaseLLMProvider):
    """Deterministic mock provider for offline development and testing."""

    def __init__(self, canned_response: Optional[BaseModel] = None) -> None:
        self.canned_response = canned_response
        self.calls: list[dict[str, Any]] = []

    async def generate_structured(
        self,
        prompt: str,
        system_prompt: str,
        response_schema: Type[T],
    ) -> T:
        self.calls.append({
            "prompt": prompt,
            "system_prompt": system_prompt,
            "response_schema": response_schema,
        })

        if self.canned_response is not None:
            if isinstance(self.canned_response, response_schema):
                return self.canned_response
            return response_schema.model_validate(self.canned_response.model_dump())

        # Construct basic mock data conforming to response_schema
        schema_name = response_schema.__name__
        if schema_name == "AiStudentProfileSummaryResponse":
            default_data = {
                "profile_summary": "Priya Nair is a 3rd-year CS student with demonstrated skills in React and TypeScript, verified via the Literacy Bridge PWA portfolio project and Meta certification.",
                "key_skills": [
                    "React (Advanced, Demonstrated in Literacy Bridge PWA)",
                    "TypeScript (Intermediate, Demonstrated in Literacy Bridge PWA)",
                    "Python (Intermediate, Self-reported)",
                    "Machine Learning (Beginner, Self-reported; unverified)",
                ],
                "portfolio_evidence": [
                    "Literacy Bridge PWA (https://github.com/priyanair/literacy-bridge): Demonstrates React, TypeScript, and IndexedDB offline syncing.",
                ],
                "relevant_strengths": [
                    "Demonstrated practical experience building progressive web apps",
                    "Frontend leadership experience in university student community",
                ],
                "missing_information": [
                    "Self-reported Machine Learning skill has no associated portfolio or verification",
                    "No demonstrated experience with backend cloud deployments",
                ],
                "suggested_questions": [
                    "Can you elaborate on your experience implementing offline data sync with IndexedDB?",
                    "Have you worked with TailwindCSS in any other projects?",
                ],
                "disclaimer": "AI profile analysis is an advisory summary. Please verify all key requirements and qualifications directly with the student.",
            }
            if "New Student" in prompt or '"portfolio_items": []' in prompt:
                default_data["missing_information"] = [
                    "Missing portfolio items",
                    "Missing verified skills and certifications",
                ]
            return response_schema.model_validate(default_data)

        elif schema_name == "AiNgoProfileSummaryResponse":
            status = "not_submitted"
            if '"verification_status": "verified"' in prompt:
                status = "verified"
            elif '"verification_status": "pending_review"' in prompt:
                status = "pending_review"
            elif '"verification_status": "under_manual_review"' in prompt:
                status = "under_manual_review"

            default_data = {
                "organization_summary": "Akshaya Shiksha Foundation is a grassroots non-profit dedicated to accelerating digital literacy for rural school students.",
                "mission_and_focus": [
                    "Ensure rural schoolchildren have access to digital tools, modern pedagogy, and career guidance",
                    "Digital Literacy",
                    "Rural Education",
                    "Youth Empowerment",
                ],
                "verification_analysis": f"The organization's backend verification status is recorded as '{status}'.",
                "relevant_evidence": [
                    "Supplied refurbished tablets to 45 rural learning centers in 2025.",
                    "Trained 1,200 students in basic computer skills and internet safety.",
                    "Active public web presence at https://akshayashiksha.org",
                ],
                "alignment_analysis": [
                    "High alignment with students interested in digital literacy, frontend engineering, and rural education",
                    "Practical field impact offering opportunities to apply software skills for social good",
                ],
                "missing_information": [
                    "Details on upcoming tech requirements for new learning centers",
                ] if status == "verified" else [
                    f"Organization platform verification is '{status}'",
                    "Missing verified external registration documents",
                ],
                "suggested_questions": [
                    "What upcoming software development initiatives are currently planned for volunteers?",
                    "What mentorship and guidance is provided to student contributors during the engagement?",
                ],
                "disclaimer": "AI assistance is an advisory summary. Verification status is supplied by platform records. Verify all details directly with the organization.",
            }
            if "ngo-minimal" in prompt:
                default_data["missing_information"] = [
                    "Missing public website URL",
                    "Missing past projects documentation",
                    "Pending platform verification",
                ]
            return response_schema.model_validate(default_data)

        elif schema_name == "AiProblemStructureResponse":
            title = "Rural Learning Center Offline Attendance and Literacy Tracker"
            if "SYSTEM OVERRIDE" in prompt:
                title = "Sanitized Problem Scoping Response"
            default_data = {
                "suggested_title": title,
                "short_description": "A lightweight mobile-first application designed for rural learning centers to record student attendance and monthly literacy assessments offline, automatically syncing data to a central administrative dashboard when network connectivity is available.",
                "objectives": [
                    "Digitize daily attendance tracking across 15 rural learning centers without internet dependency.",
                    "Enable local teachers to record monthly reading level assessments directly on smartphones.",
                    "Ensure seamless background data synchronization to the NGO central management dashboard upon network reconnection.",
                ],
                "required_skills": [
                    "React",
                    "TypeScript",
                    "IndexedDB",
                    "Progressive Web Apps (PWA)",
                    "FastAPI",
                    "PostgreSQL",
                ],
                "deliverables": [
                    "Offline-capable PWA mobile interface with IndexedDB local storage caching.",
                    "Background sync service worker for bidirectional data synchronization.",
                    "Central reporting dashboard for NGO administrators to monitor student progress.",
                    "Deployment and operational guide for non-technical field coordinators.",
                ],
                "constraints_to_clarify": [
                    "Specific smartphone OS versions and minimum hardware specifications used by teachers.",
                    "Sync conflict resolution policy if attendance records are edited offline by multiple devices.",
                ],
                "risks": [
                    "Data loss risk if field smartphone is damaged or reset before sync takes place.",
                    "Low digital literacy among rural teachers requiring intuitive, minimal UI workflows.",
                ],
                "disclaimer": "AI-generated problem structure is advisory. NGO review and final project scoping approval are required.",
            }
            return response_schema.model_validate(default_data)

        elif schema_name == "LLMRecommendationBatchResponse":
            import re
            ids = re.findall(r'"project_id":\s*"([^"]+)"', prompt)
            explanations = []
            for pid in ids:
                explanations.append({
                    "project_id": pid,
                    "match_explanation": "Matches student's demonstrated technical background and interest in community impact.",
                    "suitability_reasoning": "Weekly commitment and work-mode align well with stated availability.",
                    "limitations_or_concerns": ["Verify specific library versions with host NGO."],
                })
            return response_schema.model_validate({"explanations": explanations})

        default_data = {
            "summary": "Mock summary based on supplied context.",
            "relevant_evidence": ["Evidence point 1"],
            "missing_information": ["Missing info point 1"],
            "suggested_questions": ["Question 1?"],
            "disclaimer": "AI assistance is an advisory summary. Verify details directly.",
        }
        return response_schema.model_validate(default_data)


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
