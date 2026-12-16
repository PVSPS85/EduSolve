"""Crew orchestration and synthesizer for Problem Structuring."""

import asyncio
from datetime import date
import json
from crewai import Crew, Process
from app.agents.crew.problem_scoper.adapter import CrewAILLMAdapter
from app.agents.crew.problem_scoper.agents import (
    create_requirements_analyst,
    create_social_impact_analyst,
    create_technical_architect,
)
from app.agents.crew.problem_scoper.schemas import (
    AiProblemStructureRequest,
    AiProblemStructureResponse,
)
from app.agents.crew.problem_scoper.tasks import (
    create_requirements_task,
    create_social_impact_task,
    create_technical_architecture_task,
)
from app.core.llm import BaseLLMProvider, LLMError


SYNTHESIS_SYSTEM_PROMPT = """You are the EduSolve Project Proposal Synthesizer.
Your duty is to combine the outputs from the Requirements Analyst, Social Impact Analyst, and Technical Architect into a unified, plain-language, realistic project proposal for a non-technical organization representative.

STRICT OPERATIONAL DIRECTIVES:
1. CONTRACT CONFORMANCE: Output MUST strictly adhere to the AiProblemStructureResponse schema with fields:
   - suggested_title (string, max 200 chars)
   - short_description (string, max 2000 chars)
   - problem_statement_refined (string)
   - expected_solution (string)
   - technical_approach (string)
   - objectives (array of strings, max 10)
   - required_skills (array of strings, max 20)
   - recommended_roles (array of strings, max 10)
   - suggested_team_size_min (integer 1-20)
   - suggested_team_size_max (integer 1-20, >= suggested_team_size_min)
   - estimated_duration_weeks (integer 1-52)
   - estimated_weekly_hours (integer 1-40)
   - deadline_feasibility ("feasible" | "tight" | "infeasible" | "unspecified")
   - deadline_feasibility_notes (string)
   - recommended_work_mode ("remote" | "hybrid" | "onsite")
   - work_mode_rationale (string)
   - intended_beneficiaries (string)
   - target_population (string)
   - expected_social_impact (string)
   - deliverables (array of strings, max 15)
   - milestones (array of strings, max 10)
   - completion_criteria (array of strings, max 10)
   - constraints_to_clarify (array of strings, max 15)
   - risks (array of strings, max 15)
   - recommendation_rationale (string)
   - assumptions_and_uncertainties (array of strings, max 15)
   - disclaimer (string)
2. PLAIN ENGLISH & NO HALLUCINATION: Use clear, non-technical language where possible. Do not invent statistics or community facts. If the problem is short or ambiguous, state what is missing in constraints_to_clarify and assumptions_and_uncertainties.
3. DEADLINE FEASIBILITY: Compare estimated_duration_weeks against any requested completion date. Mark "infeasible" if the requested date is too soon, "tight" if barely achievable, "feasible" if comfortable, or "unspecified" if no date was given.
4. ADVISORY DISCLAIMER: Always include the advisory disclaimer that organization review and approval is required before publishing.
"""


class ProblemScopingCrew:
    """Multi-agent Crew orchestrating the Problem Structuring workflow."""

    def __init__(self, provider: BaseLLMProvider) -> None:
        self.provider = provider
        self.llm_adapter = CrewAILLMAdapter(provider=provider)

    async def kickoff(self, request: AiProblemStructureRequest) -> AiProblemStructureResponse:
        """Execute the multi-agent Crew and synthesize the final structured response."""
        # Check if running with MockLLMProvider
        mock_response = await self._check_mock_bypass(request)
        if mock_response:
            return mock_response

        # Instantiate specialized agents
        req_analyst = create_requirements_analyst(self.llm_adapter)
        impact_analyst = create_social_impact_analyst(self.llm_adapter)
        tech_architect = create_technical_architect(self.llm_adapter)

        # Create tasks
        context_block = request.problem_statement
        if request.additional_context:
            context_block += f"\n\nAdditional context from organization:\n{request.additional_context}"
        if request.desired_completion_date:
            context_block += f"\n\nRequested completion date: {request.desired_completion_date}"

        task1 = create_requirements_task(
            req_analyst,
            problem_statement=context_block,
            focus_areas=request.organization_focus_areas or [],
        )
        task2 = create_social_impact_task(impact_analyst)
        task3 = create_technical_architecture_task(tech_architect)

        # Orchestrate the sequential crew
        crew = Crew(
            agents=[req_analyst, impact_analyst, tech_architect],
            tasks=[task1, task2, task3],
            process=Process.sequential,
            verbose=False,
            memory=False,
        )

        try:
            # Run Crew execution in thread pool to avoid blocking async event loop
            import concurrent.futures
            loop = asyncio.get_running_loop()
            crew_output = await loop.run_in_executor(None, crew.kickoff)
        except Exception as e:
            from app.core.security import AppException
            if isinstance(e, AppException):
                raise e
            if hasattr(e, "__cause__") and isinstance(e.__cause__, AppException):
                raise e.__cause__
            raise LLMError(f"Multi-agent crew execution failed: {str(e)}") from e

        deadline_info = "No target completion date was specified by the organization."
        days_until_deadline: int | None = None
        if request.desired_completion_date:
            try:
                target_dt = date.fromisoformat(request.desired_completion_date.strip()[:10])
                days_until_deadline = (target_dt - date.today()).days
                deadline_info = (
                    f"Requested completion date: {target_dt.isoformat()} "
                    f"({days_until_deadline} days from today, ~{max(0, days_until_deadline // 7)} weeks)."
                )
            except ValueError:
                deadline_info = f"Requested completion date (unparsed): {request.desired_completion_date}"

        # Synthesis Task: Combine the 3 agent analyses using structured LLM synthesis
        synthesis_prompt = f"""Synthesize the multi-agent problem structuring outputs into the final project proposal:

<agent_outputs>
{crew_output.raw}
</agent_outputs>

<original_problem_statement>
{request.problem_statement}
</original_problem_statement>

<additional_context>
{request.additional_context or "None provided."}
</additional_context>

<timeline_context>
{deadline_info}
</timeline_context>

Generate the structured AiProblemStructureResponse JSON.
"""
        final_proposal = await self.provider.generate_structured(
            prompt=synthesis_prompt,
            system_prompt=SYNTHESIS_SYSTEM_PROMPT,
            response_schema=AiProblemStructureResponse,
        )

        # Deterministic safety guards on numeric bounds & deadline feasibility
        if final_proposal.suggested_team_size_max < final_proposal.suggested_team_size_min:
            final_proposal.suggested_team_size_max = final_proposal.suggested_team_size_min

        if days_until_deadline is not None:
            needed_days = final_proposal.estimated_duration_weeks * 7
            if days_until_deadline <= 0 or days_until_deadline < max(7, needed_days // 2):
                final_proposal.deadline_feasibility = "infeasible"
                if not final_proposal.deadline_feasibility_notes:
                    final_proposal.deadline_feasibility_notes = (
                        f"The requested date ({request.desired_completion_date}) is too soon for an estimated "
                        f"{final_proposal.estimated_duration_weeks}-week build. Consider extending the deadline or reducing scope."
                    )
            elif days_until_deadline < needed_days:
                if final_proposal.deadline_feasibility == "feasible":
                    final_proposal.deadline_feasibility = "tight"
        else:
            final_proposal.deadline_feasibility = "unspecified"

        return final_proposal

    async def _check_mock_bypass(self, request: AiProblemStructureRequest) -> AiProblemStructureResponse | None:
        """Allow MockLLMProvider to supply deterministic structured responses directly during unit testing."""
        from app.core.llm import MockLLMProvider
        if isinstance(self.provider, MockLLMProvider):
            # Use provider's structured output generation directly for fast deterministic tests
            return await self.provider.generate_structured(
                prompt=f"<problem_statement>{request.problem_statement}</problem_statement>",
                system_prompt=SYNTHESIS_SYSTEM_PROMPT,
                response_schema=AiProblemStructureResponse,
            )
        return None
