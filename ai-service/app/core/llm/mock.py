"""Deterministic mock LLM provider for unit testing."""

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

from .base import BaseLLMProvider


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


