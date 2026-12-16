"""Base LLM provider interface and exception types."""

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


