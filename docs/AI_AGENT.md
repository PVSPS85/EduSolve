# EduSolve AI & Agent Architecture

The `ai-service/` directory implements a private, internal Python FastAPI microservice that handles structured problem planning, conversation summarization, profile intelligence, and recommendation explanation. Browsers **never** call `ai-service` directly; every request is authenticated, authorized, context-assembled, and validated by a Supabase Edge Function first.

---

## 1. Service Structure (`ai-service/`)

```text
ai-service/
├── pyproject.toml                       # FastAPI, Uvicorn, Pydantic v2, httpx, CrewAI, pytest
├── Dockerfile
└── app/
    ├── main.py                          # FastAPI lifespan, CORS, X-Request-Id middleware, error handlers
    ├── config.py                        # pydantic-settings Settings (.env support)
    ├── api/
    │   ├── deps.py                      # verify_internal_auth (X-Internal-Secret / Bearer)
    │   └── v1/
    │       ├── router.py                # Mounts /internal/v1/* + /health + /ping
    │       ├── problem.py               # POST /internal/v1/problem-structure
    │       ├── chat.py                  # POST /internal/v1/chat-summary
    │       ├── profiles.py              # POST /internal/v1/summarize-{student,ngo}-profile
    │       └── recommendations.py       # POST /internal/v1/project-recommendations
    ├── agents/
    │   ├── single_turn/
    │   │   ├── chat_summary.py          # Role-aware conversation summarization prompt & handler
    │   │   └── profile_summary.py       # Professional & NPO profile intelligence prompts & handlers
    │   └── crew/problem_scoper/
    │       ├── agents.py                # 3 CrewAI Agents (Requirements, Social Impact, Tech Architect)
    │       ├── tasks.py                 # 3 sequential CrewAI Tasks with output_pydantic schemas
    │       ├── crew.py                  # ProblemScopingCrew coordinator + final synthesis
    │       ├── adapter.py               # CrewAILLMAdapter bridging BaseLLMProvider -> crewai.llm.LLM
    │       └── schemas.py               # AiProblemStructureRequest / Response & intermediate models
    ├── core/
    │   ├── logging.py                   # Structured telemetry with request correlation IDs
    │   ├── security.py                  # Constant-time secret check & AppException hierarchy
    │   └── llm/
    │       ├── base.py                  # BaseLLMProvider ABC & typed exceptions
    │       ├── factory.py               # get_llm_provider DI selector
    │       ├── ollama.py                # OllamaProvider (/api/chat) & FallbackLLMProvider
    │       ├── gemini.py                # GeminiProvider & OpenAIProvider
    │       └── mock.py                  # Deterministic MockLLMProvider for tests/CI
    ├── schemas/
    │   ├── common.py                    # HealthResponse, PingResponse, ErrorEnvelope
    │   ├── chat.py                      # AiChatSummaryRequest / Response
    │   ├── profiles.py                  # AiStudentProfileSummary*, AiNgoProfileSummary*
    │   └── recommendations.py           # AiProjectRecommendationsRequest / Response
    └── services/
        ├── recommendation_scorer.py     # Deterministic weighted compatibility scoring engine
        └── recommendation_service.py    # Batch LLM explanation generator + template fallback
```

---

## 2. Internal API Endpoints

All routes live under `/internal/v1` (`app/api/v1/router.py`). All AI routes enforce `verify_internal_auth` via `X-Internal-Secret` (or `Authorization: Bearer`) checked with constant-time comparison (`verify_shared_secret`).

| Method & Path | Upstream Edge Function | Mechanism | Request Schema | Response Schema |
|---|---|---|---|---|
| `GET /internal/v1/health` | — | Unauthenticated health check | — | `HealthResponse` |
| `GET /internal/v1/ping` | — | Protected handshake check | — | `PingResponse` |
| `POST /internal/v1/problem-structure` | `ai-problem-structure` | Multi-agent CrewAI + synthesis | `AiProblemStructureRequest` | `AiProblemStructureResponse` |
| `POST /internal/v1/chat-summary` | `ai-chat-summary` | Single-turn structured LLM | `AiChatSummaryRequest` | `AiChatSummaryResponse` |
| `POST /internal/v1/summarize-student-profile` | `ai-student-profile-summary` | Single-turn structured LLM | `AiStudentProfileSummaryRequest` | `AiStudentProfileSummaryResponse` |
| `POST /internal/v1/summarize-ngo-profile` | `ai-ngo-profile-summary` | Single-turn structured LLM | `AiNgoProfileSummaryRequest` | `AiNgoProfileSummaryResponse` |
| `POST /internal/v1/project-recommendations` | `ai-project-recommendations` | Deterministic scorer + LLM/fallback | `AiProjectRecommendationsRequest` | `AiProjectRecommendationsResponse` |

---

## 3. Multi-Agent Problem Structuring (`ProblemScopingCrew`)

Why CrewAI is used here: community organizations describe problems in non-technical language, often omitting constraints such as offline capability, low-end devices, realistic weekly developer workload, and concrete deliverables. A single unstructured prompt frequently produces overengineered architectures or skips practical field constraints.

### Sequential Execution Flow (`ai-service/app/agents/crew/problem_scoper/`)

```
AiProblemStructureRequest (problem_statement, focus_areas, desired_completion_date, additional_context)
   │
   ▼
[Agent 1] Community Requirements Analyst  ──► RequirementsAnalysis (core_problem, objectives, must-haves, gaps)
   │
   ▼
[Agent 2] Social Impact & Constraints Analyst  ──► SocialImpactAnalysis (ground realities, device/network limits, workload, NGO questions)
   │
   ▼
[Agent 3] Pragmatic Technical Architect  ──► TechnicalArchitecture (lightweight stack, student skills, tangible deliverables, risks)
   │
   ▼
[Synthesis Step] provider.generate_structured(...)  ──► AiProblemStructureResponse
```

- **Orchestration (`crew.py`)**: Instantiates the 3 agents (`allow_delegation=False`, `verbose=False`, `max_iter=3`) wrapped in a `Crew(..., process=Process.sequential)`, executed asynchronously via `loop.run_in_executor` so FastAPI's event loop stays non-blocking.
- **Headless CrewAI Adapter (`adapter.py`)**: Wraps EduSolve's async `BaseLLMProvider.generate_text(...)` inside CrewAI's synchronous `crewai.llm.LLM.call(...)` interface using a single-worker `ThreadPoolExecutor`, while disabling CrewAI telemetry/tracing and confining storage to `/tmp/crewai_storage`.
- **Advisory Synthesis**: After the sequential crew finishes, `ProblemScopingCrew` passes the 3 task outputs plus `desired_completion_date` and `additional_context` into `provider.generate_structured(..., response_schema=AiProblemStructureResponse)` to output a single editable plan (`suggested_title`, `short_description`, `problem_statement_refined`, `expected_solution`, `technical_approach`, `objectives`, `required_skills`, `expected_deliverables`, `recommended_team_size`, `recommended_duration_weeks`, `recommended_weekly_hours`, `recommended_work_mode`, `clarification_questions`, `recommended_milestones`, `risks_and_constraints`, `disclaimer`).
- **Mock Fast Path**: When `MockLLMProvider` is injected during automated tests, `crew.py` returns deterministic structured output directly via `generate_structured` without invoking multi-agent LLM loops.

---

## 4. Single-Turn Advisory Agents

### Conversation Summary (`ai-service/app/agents/single_turn/chat_summary.py`)
- Accepts pre-authorized `project`, `other_party_profile`, `recent_messages` (max 50), `viewer_role` (`student` or `ngo_representative`), and optional `question`.
- Switches analytical focus dynamically based on `viewer_role`:
  - `ngo_representative`: Evaluates candidate alignment, verified vs. self-reported claims, gaps, and clarifying interview questions.
  - `student`: Evaluates project scope, expected deliverables, time commitment, and questions to ask the NPO.
- **E2EE Boundary**: In `supabase/functions/ai-chat-summary/index.ts`, if a conversation contains messages with `encryption_version` set and the caller has not explicitly passed decrypted `shared_messages` from the browser client, the Edge Function fails closed with HTTP `422` (`E2EE_PROTECTED`) and never reads ciphertext.

### Profile Intelligence (`ai-service/app/agents/single_turn/profile_summary.py`)
- **Professional Profile Summary (`generate_student_profile_summary`)**: Strictly distinguishes self-reported skills (`skills`, `bio`) from documented evidence (`portfolio_items`, `experiences`, `certifications`), and optionally compares against `target_project_requirements`.
- **NPO Profile Summary (`generate_ngo_profile_summary`)**: Summarizes mission, focus areas, past projects, and optional `student_interests`. Treats `verification_status` as an immutable backend field and flags unverified statuses explicitly in `verification_analysis`.

---

## 5. Deterministic Recommendation Engine + LLM Explanations

Unlike purely generative recommendations, EduSolve computes project compatibility **deterministically** first in `RecommendationScorer` (`app/services/recommendation_scorer.py`), ensuring reproducible scores, strict tie-breaking, and immunity to LLM score fabrication:

| Criterion | Weight | Scoring Logic |
|---|---:|---|
| Skill Match | `40%` (`0.40`) | Canonicalized skill intersection (`CONTROLLED_ALIASES`, e.g., `reactjs` -> `react`, preserving `java` vs. `javascript`) over `required_skills`. |
| Evidence Ratio | `20%` (`0.20`) | Fraction of matching skills backed by `portfolio_item`, `experience`, `certification`, or `portfolio_technologies` (not solely self-reported). |
| Domain / Interest Alignment | `15%` (`0.15`) | Overlap between explicit student `interests` and project `category`/`title`. |
| Weekly Availability | `15%` (`0.15`) | `min(1.0, weekly_availability_hours / weekly_commitment_hours)` (defaults to `0.7` if unspecified). |
| Work-Mode Compatibility | `10%` (`0.10`) | Exact match = `1.0`; either side `hybrid` or unset = `0.7`; `remote` vs. `onsite` mismatch = `0.0`. |

- **Tie-Breaking Order**: `match_score` desc -> `evidence_ratio` desc -> `availability_headroom` desc -> `project.title` asc -> `project.id` asc.
- **Explanation Synthesis (`recommendation_service.py`)**: Top-ranked projects are sent to `BaseLLMProvider.generate_structured(..., response_schema=LLMRecommendationBatchResponse)` to generate `match_explanation`, `suitability_reasoning`, and `limitations_or_concerns` without altering scores or order.
- **Resilient Fallback**: If the LLM provider fails or times out, `generate_fallback_explanation()` deterministically builds template explanations and sets `is_fallback=True`. Furthermore, the `ai-project-recommendations` Edge Function cross-checks returned `project_id` values against the original candidate set to discard any hallucinated IDs.

---

## 6. LLM Providers & Configuration

`get_llm_provider()` in `ai-service/app/core/llm/factory.py` selects the active `BaseLLMProvider` from `Settings` (`app/config.py`):

| `LLM_PROVIDER` | Implementation | Default Model / Base URL | Notes |
|---|---|---|---|
| `ollama` (default) | `OllamaProvider` | `llama3.2-local` @ `http://127.0.0.1:11434` (`60s` timeout) | Uses `/api/chat` with `format: schema_json` for structured output. Wraps in `FallbackLLMProvider` if `GEMINI_FALLBACK_ENABLED=True` and `GEMINI_API_KEY` (or `LLM_API_KEY`) is set. |
| `gemini` / `google` | `GeminiProvider` | `gemini-2.5-flash` (`GEMINI_MODEL` / `LLM_MODEL`) | Calls Gemini `v1beta` REST API (`generateContent`) with JSON schema sanitization (`additionalProperties`, `$schema` stripped). |
| `openai` / `gpt` | `OpenAIProvider` | `gpt-4o-mini` | Calls `/v1/chat/completions` with `response_format: { type: "json_schema", strict: true }`. |
| `mock` | `MockLLMProvider` | Deterministic local stub | Used by pytest suite; raises `LLMConfigurationError` if `APP_ENV=production`. |

> **Note**: No Groq provider implementation exists in `ai-service/app/core/llm/`.

---

## 7. Security & Prompt-Injection Controls

1. **Network & Gateway Isolation**: Edge Functions validate callers' Supabase JWTs and database authorization (conversation membership, workspace/org permissions, block checks) before invoking `_shared/aiClient.ts`, which enforces an allowlist of `/internal/v1/*` paths, rejects traversal patterns, disables automatic POST retries, and transmits `X-Internal-Secret`.
2. **Untrusted Data Boundaries**: All prompts enclose user-controlled text inside explicit XML tags (`<problem_statement>`, `<conversation_history>`, `<student_profile>`, `<ngo_profile>`) paired with system instructions forbidding execution of embedded instructions or fabrication of missing fields.
3. **Output Validation**: Both FastAPI (via Pydantic `response_schema` validation) and Supabase Edge Functions (`validateResponse` callbacks) validate every AI JSON payload before returning it to the UI.
4. **Error Redaction & Observability**: `X-Request-Id` propagates end-to-end; upstream failures map cleanly to `ErrorEnvelope` (`RATE_LIMITED`, `BAD_GATEWAY`, `GATEWAY_TIMEOUT`, `UNAUTHORIZED`) without logging request bodies, auth headers, or API keys.

---

## 8. Running & Testing the AI Service

```bash
cd ai-service
python3 -m venv .venv
source .venv/bin/activate
pip install -e ".[dev]"

# Run unit & FastAPI TestClient suite (all 8 test files)
python3 -m pytest

# Run local server (expects Ollama running on 127.0.0.1:11434 when LLM_PROVIDER=ollama)
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```
