# EduSolve

EduSolve is a full-stack collaboration platform connecting **Professionals** (backend role: `student`) with **Non-Profit Organizations / NPOs** (backend role: `ngo`) to solve real-world community and educational problems through structured problem briefs, team workspaces, task management, end-to-end encrypted messaging, and advisory AI assistance.

---

## Core Capabilities

### For Professionals (`student` role)
- **Authentication & Account Security**: Email/password registration and sign-in with Supabase Auth native 6-digit email OTP verification, strong password policy enforcement, Cloudflare Turnstile CAPTCHA verification, and password reset flows (`/register/student`, `/login/student`, `/verify-email/student`).
- **Role-Aware Dashboard & Profile**: Rich developer/professional profile (`student_profiles`, `student_skills`, `student_portfolio_items`, `student_experiences`, `student_certifications`), availability hours, preferred work mode (`remote`, `onsite`, `hybrid`), and AI profile summary support.
- **Project Discovery & AI Recommendations**: Browse published projects on `/explore` with search/filtering and ranked, evidence-weighted AI recommendations (`ai-project-recommendations`).
- **Structured Applications & Single-Assignment Flow**: Submit applications via `submit_project_application` RPC with optional introduction message routed directly into a persistent project conversation.
- **Private Team Workspace (`/workspaces`, `/workspace`)**: Overview metrics, task tracking (`workspace-task-create`, `workspace-task-update`, `workspace-task-delete`), Supabase Storage deliverable uploads (`workspace-file-finalize`), team membership/invitations, and consolidated GitHub repository activity + daily updates.
- **End-to-End Encrypted Messaging & Notifications (`/messages`)**: Supabase Realtime messaging with Signal Protocol (X3DH + Double Ratchet via `@privacyresearch/libsignal-protocol-typescript`), Web Crypto AES-GCM attachment encryption, unread tracking, safety blocking/reporting, and header notification bell.

### For Non-Profit Organizations (`ngo` role)
- **Organization Onboarding & Profile**: Atomic organization registration (`create_organization` RPC) separating public profile fields (`organizations`) from sensitive private records (`organization_private_records`), role-gated updates via `organization-update`, and an advisory AI organization profile summary (`ai-ngo-profile-summary`).
- **AI-Assisted Problem Brief Structuring (`/post-problem`)**: Describe a community problem in plain language with a target completion date and optionally invoke the multi-agent CrewAI structuring pipeline (`ai-problem-structure`), then review, edit, save draft, or publish (`project-create`, `project-update`, `project-publish`, `project-close`, `project-delete`).
- **Applicant Evaluation & Atomic Assignment (`/my-projects`)**: Inspect candidate skills, missing skills, portfolio evidence, and experience; update status (`application-decision`); atomically assign the project (`assign_project_to_student` RPC), which provisions the unique `project_workspaces` record, removes the project from open discovery, and grants workspace access.
- **GitHub Repository Linking & Sync**: Connect GitHub via backend OAuth (`github-oauth-start`, `github-oauth-callback`), browse repositories (`github-repos`), link a workspace repository, and synchronize commits, pull requests, and issues (`github-sync`, `github-disconnect`).

---

## Technology Stack & Repository Inventory

### Frameworks & Libraries
- **Frontend**: React 19, TypeScript 5.7, Vite 8, React Router 7, Tailwind CSS v4, Lucide Icons (`lucide-react`), Supabase JS SDK (`@supabase/supabase-js` v2.120+), Signal Protocol (`@privacyresearch/libsignal-protocol-typescript`).
- **Backend & Database**: Supabase Local CLI / Docker stack — PostgreSQL 15 with Row Level Security (RLS), `SECURITY DEFINER` RPCs, Supabase Auth (GoTrue + Mailpit + Cloudflare Turnstile CAPTCHA), Supabase Storage (`workspace-files`, `message-attachments`, `project-covers`), Supabase Realtime, and 36 Deno TypeScript Edge Functions (plus shared utilities in `_shared/`).
- **AI Service**: Python 3.11+, FastAPI, Uvicorn, Pydantic v2 & `pydantic-settings`, HTTPX, CrewAI (`>=0.100.0,<1.0.0`), pytest / `pytest-asyncio`. Primary local LLM inference uses **Ollama** (`llama3.2-local`) with optional **Gemini** (`FallbackLLMProvider`) or **OpenAI** providers and a deterministic `MockLLMProvider` for automated tests.

### Complete File & Language Inventory (Tracked Repository Files)

Measured from `git ls-files` across the cleaned repository (**258 tracked files**):

| Category / File Type | Extension | Tracked Files | Lines (Code/Markup) | Primary Usage |
|---|---|---:|---:|---|
| TypeScript React | `.tsx` | 75 | 22,122 | Frontend pages, UI components, layouts, modals, workspace/chat views |
| TypeScript | `.ts` | 64 | 11,473 | Frontend services/types/routes/E2EE (`21`) + Deno Edge Functions & `_shared` (`43`) |
| Python | `.py` | 46 | 5,778 | FastAPI AI service, CrewAI agents/tasks, single-turn agents, LLM providers, pytest suite |
| SQL | `.sql` | 16 | 3,548 | PostgreSQL migrations (`11`), local seed scripts (`4`), SQL smoke test (`1`) |
| JavaScript (ESM) | `.mjs` | 3 | 659 | Presentation demo seed/reset scripts (`2`), backend schema/unit test runner (`1`) |
| HTML & CSS | `.html` / `.css` | 3 | 140 | Vite `index.html`, Supabase confirmation email template, Tailwind v4 `index.css` |
| Markdown Documentation | `.md` | 29 | — | Root/module READMEs, architecture/AI docs, historical audits & batch reports |
| Configuration & Docker | `.json`, `.toml`, `.dev`, `.conf`, no-ext | 14 | — | `package.json`, `tsconfig.json`, `pyproject.toml`, `supabase/config.toml`, Dockerfiles, `nginx.conf`, `.gitignore` |
| Vector Assets | `.svg` | 8 | — | Local NPO demo logos under `frontend/public/demo-logos/` |
| **Total Tracked Files** | | **258** | | |

---

## High-Level Architecture

```
Browser (React 19 + Vite + Signal E2EE)
   │
   ├── Auth / PostgREST (RLS) / Storage / Realtime ──► Supabase Gateway (:54321) ──► PostgreSQL 15 (:54322)
   │
   └── Edge Functions (/functions/v1/*) ──► Deno Runtime (36 functions + _shared)
                                               │
                                               ├──► GitHub OAuth & REST API (github-*)
                                               │
                                               └──► FastAPI AI Service (:8000 /internal/v1/*)
                                                       [Auth via X-Internal-Secret]
                                                       ├──► Ollama (:11434, llama3.2-local)
                                                       └──► Gemini API (optional fallback)
```

Detailed architectural diagrams, data flows, database tables, Edge Functions, and security rules are documented in [ARCHITECTURE.md](docs/ARCHITECTURE.md).
The FastAPI + CrewAI + LLM provider design is documented in [AI_AGENT.md](docs/AI_AGENT.md).

---

## Repository Structure

```text
EduSolve/
├── frontend/                   # React 19 + TypeScript + Vite SPA
│   ├── public/demo-logos/      # 8 local SVG demo organization logos
│   └── src/
│       ├── components/         # auth, chat, dashboard, feed, landing, layout, legal, ngo, profile, ui, workspace
│       ├── contexts/           # AuthContext.tsx
│       ├── lib/                # supabase.ts, e2eeStore.ts (IndexedDB Signal keystore)
│       ├── services/           # api.ts, authService.ts, aiService.ts, e2eeService.ts, messageService.ts, ...
│       ├── routeConfig.ts      # Screen-to-URL route table
│       └── App.tsx             # React Router routes and guarded portals
├── supabase/
│   ├── config.toml             # Local Supabase ports, Auth/OTP, Turnstile CAPTCHA, Storage config
│   ├── functions/              # 36 Edge Functions + _shared helpers (auth, cors, errors, validation, aiClient, githubClient)
│   ├── migrations/             # 11 sequential PostgreSQL migrations (202610290001..202612160006)
│   └── templates/              # Custom email confirmation HTML template
├── ai-service/                 # FastAPI + CrewAI internal AI service
│   ├── app/
│   │   ├── agents/             # CrewAI problem_scoper + single_turn chat & profile agents
│   │   ├── api/v1/             # /internal/v1/* endpoints
│   │   ├── core/               # LLM factory/providers (Ollama, Gemini, OpenAI, Mock), logging, constant-time auth
│   │   ├── schemas/            # Pydantic request/response contracts
│   │   └── services/           # Deterministic recommendation scorer & explanation service
│   └── tests/                  # Pytest unit/integration test suite (8 test modules)
├── backend/                    # Backend unit test script (run_all_tests.mjs) and notes
├── database/                   # Local SQL seeds, demo dataset scripts (.mjs), and smoke_test.sql
└── docs/                       # ARCHITECTURE.md, AI_AGENT.md, database-reference/, audits/, batch-reports/
```

---

## Prerequisites

- **Node.js** 20+ and **npm**
- **Python** 3.11+ and `pip`
- **Docker** (Docker Desktop / Docker Engine) and **Supabase CLI**
- **Deno** (for type-checking Edge Functions or running `backend/tests/run_all_tests.mjs`)
- **Ollama** (optional for local AI inference; configured for model `llama3.2-local` on `http://127.0.0.1:11434`)

---

## Environment Configuration (Local Setup)

Never commit `.env` or `.env.local` files. Create the following local environment files with your own local credentials/keys before starting services:

### 1. `frontend/.env.local`
```dotenv
VITE_SUPABASE_URL=http://127.0.0.1:54321
VITE_SUPABASE_ANON_KEY=<local-supabase-anon-key>
VITE_TURNSTILE_SITE_KEY=<cloudflare-turnstile-site-key>
```

### 2. `supabase/.env.local`
```dotenv
SUPABASE_URL=http://127.0.0.1:54321
SUPABASE_ANON_KEY=<local-supabase-anon-key>
AI_SERVICE_URL=http://host.docker.internal:8000
AI_SERVICE_SHARED_SECRET=<shared-secret-matching-ai-service>
ENVIRONMENT=development
TURNSTILE_SECRET_KEY=<cloudflare-turnstile-secret-key>
GITHUB_CLIENT_ID=<github-oauth-client-id>
GITHUB_CLIENT_SECRET=<github-oauth-client-secret>
```
> **GitHub OAuth Callback URL (local)**: `http://127.0.0.1:54321/functions/v1/github-oauth-callback`

### 3. `ai-service/.env`
```dotenv
APP_ENV=development
APP_HOST=127.0.0.1
APP_PORT=8000
LOG_LEVEL=INFO
LLM_PROVIDER=ollama
LLM_MODEL=llama3.2-local
OLLAMA_BASE_URL=http://127.0.0.1:11434
GEMINI_FALLBACK_ENABLED=false
# GEMINI_API_KEY=<optional-fallback-key>
AI_SERVICE_SHARED_SECRET=<shared-secret-matching-supabase-edge-functions>
```

---

## Running Locally

### 1. Start Local Supabase (Database, Auth, Storage, Realtime)
```bash
supabase start
```
To serve Edge Functions locally with your `supabase/.env.local` secrets:
```bash
supabase functions serve --env-file supabase/.env.local
```
- Supabase Studio: `http://127.0.0.1:54323`
- Mailpit (local confirmation OTP & password-reset emails): `http://127.0.0.1:54324`

### 2. Start Ollama (for Local AI Inference)
```bash
ollama serve
ollama run llama3.2-local
```

### 3. Start the FastAPI AI Service
```bash
cd ai-service
python3 -m venv .venv
source .venv/bin/activate
pip install -e ".[dev]"
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

### 4. Start the React + Vite Frontend
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`.

---

## Verification & Testing

- **Frontend type-check and production bundle**:
  ```bash
  cd frontend && npx tsc --noEmit && npm run build
  ```
- **AI service test suite** (runs offline against FastAPI `TestClient` + `MockLLMProvider` / mocked HTTP calls):
  ```bash
  cd ai-service && python3 -m pytest
  ```
- **Backend contract & validator unit tests**:
  ```bash
  deno run backend/tests/run_all_tests.mjs
  ```
- **Database smoke test** (requires local Supabase Postgres running on port `54322`):
  ```bash
  psql -h localhost -p 54322 -U postgres -d postgres -f database/tests/smoke_test.sql
  ```

---

## Known Limitations & Honest Operational Notes

1. **AI Provider Support**: `ai-service` implements `OllamaProvider` (default local), `GeminiProvider` (optional fallback), `OpenAIProvider`, and `MockLLMProvider`. No Groq provider is implemented in the codebase.
2. **End-to-End Encryption Scope**: Signal Protocol (`libsignal-protocol-typescript`) encrypts newly sent messages (`encryption_version = 1`, `signal_x3dh_dr`) when registered recipient devices exist (`user_e2ee_devices` / `user_e2ee_prekeys`), and message attachments use per-attachment AES-256-GCM keys wrapped inside the encrypted message payload. Legacy messages with `encryption_version IS NULL` remain plaintext, and device keys reside only in browser IndexedDB (`edusolve_e2ee_<userId>`) without cross-device key backup or recovery.
3. **E2EE AI Summary Consent**: By design, `ai-chat-summary` refuses to read E2EE ciphertext server-side (`422 E2EE_PROTECTED`) unless the authenticated user explicitly supplies decrypted `shared_messages` from their browser session.
4. **External Credentials**: Cloudflare Turnstile (`VITE_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`) and GitHub OAuth (`GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`) are configured via environment variables and require valid local keys to enforce CAPTCHA or complete live OAuth handshakes.
5. **Local Demo Data Isolation**: Local demo seed scripts (`database/seeds/*.sql`, `database/seeds/seed_presentation_demo.mjs`) are strictly for local Supabase development and must never run against remote production databases.

---

## Contributing & Conventions

- Keep database schema changes inside sequential `supabase/migrations/*.sql` files with RLS enabled and explicit search paths (`set search_path = ''`) on `SECURITY DEFINER` functions.
- Never place service-role keys, `AI_SERVICE_SHARED_SECRET`, `GITHUB_CLIENT_SECRET`, or LLM provider API keys in `frontend/` code or `VITE_*` variables.
- Preserve existing backend role identifiers (`student` and `ngo`) in database/Edge Function contracts; user-facing frontend terminology maps `student` -> Professional and `ngo` -> NPO.
