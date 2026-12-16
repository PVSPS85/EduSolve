# EduSolve Project Structure Guide

This document describes the clean, organized structure of the EduSolve repository after Phase 4 cleanup and consolidation.

## Top-Level Layout

```text
EduSolve/
├── README.md                  # Project overview and quick-start guide
├── docs/                      # Centralized documentation
│   ├── architecture/          # System & project structure guides (PROJECT_STRUCTURE.md, BACKEND_ARCHITECTURE.md)
│   ├── audits/                # Architecture, UI/UX, integration, and cleanup audits
│   ├── batch-reports/         # Transformation batch verification reports
│   └── database-reference/    # Schema, entity dictionary, RLS guidelines, API contract mapping
├── frontend/                  # React 19 + TypeScript + Vite web application
├── supabase/                  # Authoritative PostgreSQL migrations, Edge Functions, templates, and config
├── database/                  # Local seed scripts, presentation demo seed/reset scripts, and SQL smoke tests
├── ai-service/                # FastAPI + CrewAI + Ollama/Gemini AI microservice
└── backend/                   # Legacy backend integration test runner (tests/run_all_tests.mjs)
```

---

## Where Code Belongs

| Concern | Location | Notes |
| :--- | :--- | :--- |
| **React Pages & Feature UI** | `frontend/src/components/<feature>/` | `auth/`, `chat/`, `dashboard/`, `feed/`, `landing/`, `layout/`, `ngo/`, `profile/`, `workspace/` |
| **Shared UI Primitives** | `frontend/src/components/ui/` | `Button`, `Card`, `Modal`, `Badge`, `SkillTag`, `NotificationBell`, `Input`, `Select`, `Checkbox`, `PasswordInput`, `AlertBanner`, `icons` |
| **Frontend API & Domain Services** | `frontend/src/services/` | Direct typed modules (`api.ts`, `authService.ts`, `projectService.ts`, `applicationService.ts`, `workspaceService.ts`, `messageService.ts`, `notificationService.ts`, `profileService.ts`, `safetyService.ts`, `aiService.ts`) |
| **Routing & Auth Context** | `frontend/src/routeConfig.ts`, `frontend/src/contexts/AuthContext.tsx` | URL-to-screen mapping and persistent Supabase session/role resolution |
| **Supabase Edge Functions** | `supabase/functions/<fn-name>/index.ts` | 31 independently deployed Deno endpoints |
| **Shared Edge Function Utilities** | `supabase/functions/_shared/` | `auth.ts`, `cors.ts`, `errors.ts`, `supabaseClient.ts`, `validation.ts`, `aiClient.ts` |
| **Authoritative DB Migrations** | `supabase/migrations/` | Single source of truth for schema, RLS policies, triggers, and RPCs |
| **DB Seeds & Smoke Tests** | `database/seeds/`, `database/tests/` | Local/presentation demo seeders (`seed_presentation_demo.mjs`, `reset_presentation_demo.mjs`) |
| **FastAPI Routes & AI Agents** | `ai-service/app/api/v1/`, `ai-service/app/agents/` | CrewAI problem-scoping crew and single-turn inference agents |
| **LLM Provider Package** | `ai-service/app/core/llm/` | `base.py`, `ollama.py`, `gemini.py`, `mock.py`, `factory.py` |
| **AI Service Tests** | `ai-service/tests/` | Pytest unit and provider suites |

---

## Contribution Conventions

1. **Migrations:** Add new additive SQL migrations only under `supabase/migrations/`. Never duplicate migrations into `database/`.
2. **Edge Functions:** Reuse `supabase/functions/_shared/` for auth, CORS, validation, and error envelopes. Keep each deployed endpoint in its own directory.
3. **Frontend UI:** Put reusable form/display primitives in `frontend/src/components/ui/`. Keep feature modals split from large page components when a component exceeds ~500 lines.
4. **AI Providers:** Implement new providers against `BaseLLMProvider` in `ai-service/app/core/llm/` and register them in `factory.py`.
5. **Documentation:** Place architecture guides in `docs/architecture/`, audits in `docs/audits/`, and milestone reports in `docs/batch-reports/`.
