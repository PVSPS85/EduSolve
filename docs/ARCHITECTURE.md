# EduSolve System Architecture

This document describes the production-oriented local architecture of **EduSolve** across its React frontend, Supabase Edge Functions, PostgreSQL database + RLS layer, Signal Protocol E2EE layer, GitHub OAuth pipeline, and internal FastAPI AI microservice.

---

## 1. High-Level System Architecture

```mermaid
flowchart TB
    subgraph Client["Browser Client (React 19 + TypeScript + Vite)"]
        UI["Pages & Portals (/explore, /workspaces, /messages, /post-problem)"]
        AuthCtx["AuthContext (Supabase Session + OTP/Turnstile)"]
        E2EE["Signal E2EE Service (@privacyresearch/libsignal-protocol-typescript + IndexedDB)"]
    end

    subgraph Supabase["Supabase Local Platform (:54321 Gateway)"]
        GoTrue["Auth (GoTrue + Turnstile + Mailpit :54324)"]
        PostgREST["PostgREST API (RLS-Enforced)"]
        Storage["Storage Buckets (workspace-files, message-attachments, project-covers)"]
        Realtime["Realtime (messages, conversations, tasks, files, activity)"]
        Edge["36 Deno Edge Functions (/functions/v1/*)"]
    end

    subgraph DB["PostgreSQL 15 (:54322)"]
        Tables["37 Public Tables + Private GitHub OAuth Tables"]
        RPCs["SECURITY DEFINER RPCs (create_organization, submit_project_application, assign_project_to_student, ...)"]
    end

    subgraph AI["Private AI Microservice (FastAPI :8000)"]
        FastAPI["/internal/v1/* (X-Internal-Secret Auth)"]
        CrewAI["ProblemScopingCrew (3 Sequential CrewAI Agents)"]
        SingleTurn["Single-Turn Agents & RecommendationScorer"]
        Ollama["Local Ollama (:11434, llama3.2-local) + Optional Gemini Fallback"]
    end

    GitHub["GitHub OAuth & REST API"]

    UI --> AuthCtx
    UI --> E2EE
    AuthCtx --> GoTrue
    UI --> PostgREST
    UI --> Storage
    UI --> Realtime
    UI --> Edge

    PostgREST --> Tables
    PostgREST --> RPCs
    Edge --> Tables
    Edge --> RPCs
    Edge --> Storage
    Edge --> GitHub
    Edge -->|X-Internal-Secret| FastAPI

    FastAPI --> CrewAI --> Ollama
    FastAPI --> SingleTurn --> Ollama
```

---

## 2. Role Naming Convention

EduSolve intentionally maintains a separation between **user-facing terminology** and **internal backend identifiers**:
- **`student` (backend/DB/Edge Functions)** ⇄ **Professional** (frontend UI copy, labels, onboarding, dashboards).
- **`ngo` (backend/DB/Edge Functions)** ⇄ **NPO** (frontend UI copy, labels, onboarding, dashboards).

All database enums, table names (`student_profiles`, `student_skills`, `assign_project_to_student`), RPC parameters, and Edge Function contracts continue using `student` and `ngo` to avoid breaking existing schemas and authorization logic.

---

## 3. Repository Structure & File Inventory

Across the cleaned repository, `git ls-files` tracks **258 files**:

| Directory | Purpose |
|---|---|
| `frontend/` (`115` tracked files) | React 19 + Vite 8 + TypeScript SPA (`75` `.tsx`, `21` `.ts` in `src/`, Tailwind CSS v4 `index.css`, `routeConfig.ts`, Signal E2EE keystore, 11 domain services, 8 local SVG demo NPO logos). |
| `supabase/` (`56` tracked files) | `config.toml`, email confirmation HTML template, `11` sequential PostgreSQL migrations, `36` Edge Function directories + `_shared/` (`43` `.ts` modules total). |
| `ai-service/` (`50` tracked files) | Python 3.11+ FastAPI service (`46` `.py` files including `8` pytest test files, `pyproject.toml`, `Dockerfile`). |
| `database/` (`8` tracked files) | Local seed SQL (`01`–`04`), Node `.mjs` presentation demo seed/reset scripts, `smoke_test.sql`, `README.md`. |
| `backend/` (`2` tracked files) | `backend/tests/run_all_tests.mjs` contract tests and `backend/README.md`. |
| `docs/` (`23` tracked files) | `ARCHITECTURE.md`, `AI_AGENT.md`, `database-reference/` specs, historical audits, and transformation batch reports. |
| Root (`4` tracked files) | `.gitignore`, `README.md`, and two historical batch/cleanup reports. |

Exact tracked language/format counts: **75** `.tsx`, **64** `.ts` (33,595 total TypeScript LOC across frontend + Deno), **46** `.py` (5,778 LOC), **16** `.sql` (3,548 LOC), **3** `.mjs` (659 LOC), **2** `.html` + **1** `.css` (140 LOC), **29** `.md`, **14** config/Docker files, **8** `.svg`.

---

## 4. Frontend Architecture (`frontend/src/`)

- **Routing (`routeConfig.ts`, `App.tsx`)**: Client-side React Router v7 mapping clean URLs (`/`, `/explore`, `/projects/:id`, `/post-problem`, `/my-projects`, `/workspaces`, `/workspace`, `/messages`, `/profile/student`, `/profile/ngo`, `/student/dashboard`, `/ngo/dashboard`, `/login/*`, `/register/*`, `/verify-email/*`, `/onboarding/*`, `/forgot-password`, `/reset-password`, `/terms`, `/privacy`).
- **Authentication Context (`contexts/AuthContext.tsx`)**: Subscribes to `supabase.auth.onAuthStateChange`, resolves profile (`profiles`) and active NPO membership (`organization_members`), enforces verified email confirmation before admitting users into protected routes, and coordinates sign-out cleanup.
- **Service Layer (`frontend/src/services/`)**:
  - `api.ts`: Authenticated wrapper (`supabase.functions.invoke`) handling JWT session attachment and standardized `ErrorEnvelope` extraction.
  - `authService.ts`: Signup (passing `terms_accepted` metadata + Turnstile `captchaToken`), OTP verification (`verifyOtp`), login, and password reset.
  - `projectService.ts`, `applicationService.ts`, `profileService.ts`, `workspaceService.ts`, `messageService.ts`, `notificationService.ts`, `safetyService.ts`, `aiService.ts`, `e2eeService.ts`.
- **Client Cryptography (`lib/e2eeStore.ts`, `services/e2eeService.ts`)**: Signal Protocol store persisted in browser IndexedDB (`edusolve_e2ee_<userId>`), generating identity keypairs, signed prekeys, and batches of one-time prekeys uploaded to Supabase public key tables.

---

## 5. Backend Architecture (`supabase/functions/`)

Edge Functions run in Deno using shared helpers in `supabase/functions/_shared/`:
- `auth.ts`: Verifies the caller's Bearer JWT via Supabase Auth (`requireAuth`).
- `supabaseClient.ts`: Creates RLS-scoped user clients (`createUserClient(req)`) and privileged server clients (`createServiceRoleClient()`) for strictly verified atomic mutations.
- `validation.ts`, `errors.ts`, `cors.ts`: Zod schema validation, uniform `ErrorEnvelope` responses (`status`, `code`, `message`, `request_id`), and CORS preflight headers.
- `aiClient.ts`: Hardened HTTP proxy forwarding Edge Function requests to FastAPI `/internal/v1/*` with `X-Internal-Secret`, strict endpoint allowlisting, path-traversal prevention, timeout enforcement, and response schema checks.
- `githubClient.ts`: Reads `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, and `GITHUB_REDIRECT_URI` from Edge Function environment variables and validates workspace membership.

### Edge Function Inventory (36 Functions)

| Domain | Functions |
|---|---|
| **Projects & Organizations (6)** | `organization-update`, `project-create`, `project-update`, `project-publish`, `project-close`, `project-delete` |
| **Applications (1)** | `application-decision` |
| **Workspaces (7)** | `workspace-task-create`, `workspace-task-update`, `workspace-task-delete`, `workspace-file-finalize`, `workspace-student-search`, `workspace-invitation-create`, `workspace-activity-create`, `workspace-progress-create` *(8 total)* |
| **Messaging & Safety (8)** | `conversation-list`, `conversation-create`, `message-list`, `message-send`, `message-mark-read`, `message-attachment-finalize`, `safety-report-create`, `user-block`, `user-unblock` *(9 total)* |
| **Notifications (2)** | `notification-list`, `notification-mark-read` |
| **GitHub Integration (5)** | `github-oauth-start`, `github-oauth-callback`, `github-repos`, `github-sync`, `github-disconnect` |
| **AI Gateway (5)** | `ai-problem-structure`, `ai-project-recommendations`, `ai-chat-summary`, `ai-student-profile-summary`, `ai-ngo-profile-summary` |

*(Count: 6 + 1 + 8 + 9 + 2 + 5 + 5 = 36 Edge Functions.)*

---

## 6. Database Schema, Migrations & Security (`supabase/migrations/`)

### Sequential Migrations (11 files)
1. `202610290001_initial_schema.sql` — Core 35 tables across 10 domains, enums, RLS policies, 8 core RPCs, and 3 storage buckets (`workspace-files`, `message-attachments`, `project-covers`).
2. `202611280001_security_hardening.sql` — Skill evidence enum, profile visibility tightening across shared contexts, capacity guards in `assign_project_to_student`, storage policy hardening.
3. `202611280002_invitation_capacity_enforcement.sql` — Atomic capacity checks with row locking in `review_workspace_invitation`.
4. `202612050001_fix_submit_project_application_conversation_id.sql` — Disambiguates conversation ID output in `submit_project_application`.
5. `202612050002_fix_assign_project_to_student_workspace_id.sql` — Resolves column/variable ambiguity in `assign_project_to_student`.
6. `202612160001_enable_messaging_realtime.sql` — Adds `messages` and `conversations` to `supabase_realtime` publication.
7. `202612160002_single_assignment_enforcement.sql` — Enforces atomic single-project assignment per published project via `FOR UPDATE` row locking and membership guards in `assign_project_to_student`.
8. `202612160003_submit_application_intro_message.sql` — Delivers application `intro_message` into the reused/created conversation inside `submit_project_application`.
9. `202612160004_enable_workspace_realtime.sql` — Adds workspace collaboration tables to `supabase_realtime`.
10. `202612160005_e2ee_messaging.sql` — Adds `user_e2ee_devices`, `user_e2ee_prekeys`, `claim_e2ee_prekey_bundle` RPC, and encryption metadata columns (`encryption_version`, `encrypted_payloads`) on `messages`.
11. `202612160006_github_oauth_integration.sql` — Creates `private.github_oauth_states` and `private.github_oauth_tokens` (hidden from PostgREST API) plus `internal_*` RPC helpers for Edge Function token/state management.

### Database Security Model
- **Row Level Security (RLS)** enabled across all public tables. Users only read/write rows permitted by ownership, active workspace/conversation membership, or verified directory visibility.
- **`private` Schema Isolation**: Helper predicates (`private.can_manage_org`, `private.is_blocked_pair`) and GitHub OAuth tokens/states (`private.github_oauth_*`) live outside exposed PostgREST schemas (`schemas = ["public", "storage", "graphql_public"]` in `supabase/config.toml`).
- **Transactional RPCs (`SECURITY DEFINER`, `set search_path = ''`)**: Multi-table state transitions (`create_organization`, `submit_project_application`, `assign_project_to_student`, `respond_workspace_invitation`, `review_workspace_invitation`, `complete_project`, `claim_e2ee_prekey_bundle`) run atomically inside Postgres transactions.

---

## 7. Key End-to-End Workflows

### A. Registration, CAPTCHA & Email OTP Verification
1. User completes registration form on `/register/student` or `/register/ngo`, passing client password strength rules (`lower_upper_letters_digits_symbols`, min 8 chars), mandatory Terms acceptance, and Cloudflare Turnstile widget token.
2. Supabase Auth validates the Turnstile token server-side (`[auth.captcha]` in `config.toml`) and sends a 6-digit OTP confirmation email (`supabase/templates/confirmation.html`, captured locally in Mailpit `:54324`).
3. User enters the 6-digit OTP on `/verify-email/*`, verifying ownership before `AuthContext` allows entry to protected portals.

### B. NPO Project Creation -> Application -> Atomic Assignment -> Workspace
```mermaid
sequenceDiagram
    participant NPO as NPO Browser
    participant Edge as Supabase Edge Functions
    participant AI as FastAPI + CrewAI
    participant DB as Postgres RPCs / RLS
    participant Pro as Professional Browser

    NPO->>Edge: POST /ai-problem-structure
    Edge->>AI: POST /internal/v1/problem-structure (X-Internal-Secret)
    AI-->>Edge: Structured plan (title, objectives, skills, deliverables, milestones)
    Edge-->>NPO: Editable proposal
    NPO->>Edge: POST /project-create + /project-publish
    Pro->>DB: RPC submit_project_application(project_id, intro_message)
    DB-->>DB: Upsert application + ensure unique conversation + insert intro_message
    NPO->>Edge: POST /application-decision (under_review / declined)
    NPO->>DB: RPC assign_project_to_student(project_id, student_id)
    DB-->>DB: Lock project FOR UPDATE, set status=in_progress, create 1:1 workspace, add members
```

### C. E2EE Messaging Flow (`Signal Protocol`)
1. On login/messages mount, `e2eeService.ensureDeviceRegistered(userId)` generates an identity keypair, signed prekey, and one-time prekeys in IndexedDB and publishes public keys to `user_e2ee_devices` / `user_e2ee_prekeys`.
2. When sending a message, the sender fetches recipient devices via `claim_e2ee_prekey_bundle`, establishes Signal sessions via `SessionBuilder`/`SessionCipher`, encrypts the plaintext payload (and optional AES-256-GCM attachment metadata) per recipient device plus an AES self-copy key envelope for the sender's own device, and sends ciphertext envelopes through `message-send`.
3. Recipients receive the Supabase Realtime `INSERT` event on `messages`, decrypt locally in IndexedDB, and render plaintext without server decryption keys.

### D. GitHub OAuth & Workspace Sync
1. A workspace member clicks **Connect GitHub** -> `github-oauth-start` generates a cryptographically random CSRF `state` saved in `private.github_oauth_states` and returns GitHub's authorize URL (`scope=read:user repo`).
2. GitHub redirects back to `http://127.0.0.1:54321/functions/v1/github-oauth-callback`. The Edge Function atomically consumes `state`, exchanges the `code` for tokens using backend `GITHUB_CLIENT_SECRET`, stores tokens inside `private.github_oauth_tokens`, and redirects back to `/workspace`.
3. `github-repos` lists available repositories; `github-sync` links a repository to `github_repositories` and syncs commits, pull requests, and issues into `github_events` + the consolidated **GitHub Activities** tab.
