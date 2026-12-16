"""Schemas for CrewAI Problem Structuring."""

from typing import List, Literal, Optional
from pydantic import BaseModel, ConfigDict, Field


class AiProblemStructureRequest(BaseModel):
    """Request payload for multi-agent problem structuring."""

    model_config = ConfigDict(extra="forbid")

    problem_statement: str = Field(
        ...,
        min_length=20,
        max_length=10000,
        description="Unstructured community problem statement provided by the organization",
    )
    organization_focus_areas: Optional[List[str]] = Field(
        default_factory=list,
        description="Optional core impact domains of the organization",
    )
    desired_completion_date: Optional[str] = Field(
        default=None,
        max_length=40,
        description="Optional ISO YYYY-MM-DD target completion date requested by the organization",
    )
    additional_context: Optional[str] = Field(
        default=None,
        max_length=3000,
        description="Optional practical context, constraints, or local requirements",
    )


class RequirementsAnalysis(BaseModel):
    """Output from Agent 1: Requirements Analyst."""

    core_problem: str = Field(..., description="The fundamental community problem identified")
    target_beneficiaries: Optional[str] = Field(None, description="Intended beneficiaries identified only if described")
    functional_objectives: List[str] = Field(..., description="Specific functional goals extracted from the statement")
    essential_requirements: List[str] = Field(..., description="Must-have functional components")
    optional_features: List[str] = Field(default_factory=list, description="Nice-to-have or future additions")
    missing_requirements: List[str] = Field(default_factory=list, description="Ambiguous or unstated requirements")


class SocialImpactAnalysis(BaseModel):
    """Output from Agent 2: Social Impact and Constraints Analyst."""

    community_context: str = Field(..., description="Social and local setting analysis")
    practical_constraints: List[str] = Field(..., description="Device access, internet connectivity, local realities")
    volunteer_workload_and_feasibility: str = Field(..., description="Realistic scope for developer contributors")
    ethical_and_accessibility_concerns: List[str] = Field(..., description="Accessibility, privacy, language, or ethical risks")
    questions_for_ngo: List[str] = Field(..., description="Clarification questions the organization must answer")


class TechnicalArchitecture(BaseModel):
    """Output from Agent 3: Technical Architect."""

    technical_approach: str = Field(..., description="Pragmatic architecture without overengineering")
    recommended_skills: List[str] = Field(..., description="Justified technologies suitable for developers")
    student_deliverables: List[str] = Field(..., description="Concrete tangible deliverables")
    technical_dependencies_and_risks: List[str] = Field(..., description="Technical bottlenecks, offline sync, or deployment risks")


class AiProblemStructureResponse(BaseModel):
    """Final proposal synthesized from all agents."""

    model_config = ConfigDict(extra="forbid")

    suggested_title: str = Field(
        ...,
        max_length=200,
        description="Concise, professional project title",
    )
    short_description: str = Field(
        ...,
        max_length=2000,
        description="Refined 2-3 sentence overview of the project scope",
    )
    problem_statement_refined: str = Field(
        default="",
        max_length=5000,
        description="Clear, structured full problem statement preserving the organization's intent",
    )
    expected_solution: str = Field(
        default="",
        max_length=3000,
        description="Plain-language summary of the expected solution",
    )
    technical_approach: str = Field(
        default="",
        max_length=3000,
        description="Pragmatic technical approach without unnecessary complexity",
    )
    objectives: List[str] = Field(
        ...,
        max_length=10,
        description="Specific functional outcomes and goals",
    )
    required_skills: List[str] = Field(
        ...,
        max_length=20,
        description="Realistic skills and technologies suitable for developer contributors",
    )
    recommended_roles: List[str] = Field(
        default_factory=list,
        max_length=10,
        description="Suggested contributor roles (e.g. Frontend Developer, UI/UX Designer)",
    )
    suggested_team_size_min: int = Field(
        default=2,
        ge=1,
        le=20,
        description="Suggested minimum number of developers",
    )
    suggested_team_size_max: int = Field(
        default=4,
        ge=1,
        le=20,
        description="Suggested maximum number of developers",
    )
    estimated_duration_weeks: int = Field(
        default=6,
        ge=1,
        le=52,
        description="AI-estimated project duration in weeks",
    )
    estimated_weekly_hours: int = Field(
        default=5,
        ge=1,
        le=40,
        description="Suggested weekly effort per developer in hours",
    )
    deadline_feasibility: Literal["feasible", "tight", "infeasible", "unspecified"] = Field(
        default="unspecified",
        description="Evaluation of requested completion date vs estimated duration",
    )
    deadline_feasibility_notes: str = Field(
        default="",
        max_length=1000,
        description="Plain-language explanation of timeline feasibility and scope adjustments if needed",
    )
    recommended_work_mode: Literal["remote", "hybrid", "onsite"] = Field(
        default="remote",
        description="Recommended collaboration mode",
    )
    work_mode_rationale: str = Field(
        default="",
        max_length=1000,
        description="Plain-language explanation for why this work mode fits",
    )
    intended_beneficiaries: str = Field(
        default="",
        max_length=1000,
        description="Who directly benefits from the project",
    )
    target_population: str = Field(
        default="",
        max_length=500,
        description="Target community group or demographic described in the problem",
    )
    expected_social_impact: str = Field(
        default="",
        max_length=1500,
        description="Expected community or social impact",
    )
    deliverables: List[str] = Field(
        ...,
        max_length=15,
        description="Concrete deliverables (code, docs, training materials)",
    )
    milestones: List[str] = Field(
        default_factory=list,
        max_length=10,
        description="Suggested phase milestones",
    )
    completion_criteria: List[str] = Field(
        default_factory=list,
        max_length=10,
        description="Clear criteria indicating the project is ready for handover",
    )
    constraints_to_clarify: List[str] = Field(
        ...,
        max_length=15,
        description="Practical community and field constraints the organization must clarify",
    )
    risks: List[str] = Field(
        ...,
        max_length=15,
        description="Feasibility, technical, social, or workload risks",
    )
    recommendation_rationale: str = Field(
        default="",
        max_length=2000,
        description="Plain-language explanation of why the AI recommended this team size, timeline, and approach",
    )
    assumptions_and_uncertainties: List[str] = Field(
        default_factory=list,
        max_length=15,
        description="Explicit assumptions or uncertainties when the input problem is brief or ambiguous",
    )
    disclaimer: str = Field(
        default="AI assistance is an advisory draft. Organization representatives must review, edit, and approve all estimates, deliverables, and requirements before publishing.",
        description="Standard advisory disclaimer emphasizing human-in-the-loop review and approval",
    )
