# EduSolve — Master Transformation Audit & Architecture Plan

**Audit Date:** 2026-12-16  
**Branch:** `backend`  
**Audit Mode:** Strictly read-only inspection (no source edits, no schema/DB changes, no package installs).  
**Baseline:** [EDUSOLVE_INTEGRATION_AUDIT.md](file:///Users/pranav/Documents/edusolve/EduSolve/EDUSOLVE_INTEGRATION_AUDIT.md) (24/25 capabilities PASS; GitHub OAuth `BLOCKED` on missing external credentials).

---

## A. Existing Architecture Map

### 1. Frontend Architecture (`frontend/src/`)
- **Stack:** React 19 (`^19.0.0`), TypeScript (`^5.7.0`), Vite (`^8.0.5`), Tailwind CSS v4 (`^4.0.0`), `react-router` (`^7.9.5`), `@supabase/supabase-js` (`^2.120.0`), `lucide-react`.
- **Entry & Routing:** [main.tsx](file:///Users/pranav/Documents/edusolve/EduSolve/frontend/src/main.tsx) mounts `AuthProvider`, `RouterProvider` ([router.tsx](file:///Users/pranav/Documents/edusolve/EduSolve/frontend/src/router.tsx)), and `DemoDataBadge`. All routes resolve through a single 1,131-line component [App.tsx](file:///Users/pranav/Documents/edusolve/EduSolve/frontend/src/App.tsx) using `location.pathname` as the screen source of truth.
- **Auth & Role Resolution:** [AuthContext.tsx](file:///Users/pranav/Documents/edusolve/EduSolve/frontend/src/contexts/AuthContext.tsx) + [authService.ts](file:///Users/pranav/Documents/edusolve/EduSolve/frontend/src/services/authService.ts) resolve `role` server-derived from `platform_admins`, `organization_members` (`ngo`), and `student_profiles` (`student`). User-facing text was recently updated from `Student` → `Developer`, while internal backend role checks remain `'student'`.
- **Service Layer:** `frontend/src/services/` (`api.ts`, `authService.ts`, `profileService.ts`, `projectService.ts`, `applicationService.ts`, `workspaceService.ts`, `messageService.ts`, `notificationService.ts`, `safetyService.ts`, `aiService.ts`).

### 2. Backend & Edge Functions (`supabase/functions/`)
- **30 Deno Edge Functions** using shared modules in `supabase/functions/_shared/` (`auth.ts`, `cors.ts`, `errors.ts`, `supabaseClient.ts`, `validation.ts`, `aiClient.ts`).
- **Two-client pattern:** `createUserClient(req)` (forwards caller JWT so PostgreSQL RLS enforces reads/checks) and `createServiceRoleClient()` (used strictly server-side *after* explicit JWT & role/membership verification).
- **Direct PostgREST / RPC:** Student profile CRUD, saved/dismissed projects, and workspace/feed reads go through `@supabase/supabase-js` with RLS enforced. RPCs handle `create_organization`, `submit_project_application`, `assign_project_to_student`, `respond_workspace_invitation`, and `review_workspace_invitation`.

### 3. AI Architecture (`ai-service/app/`)
- **FastAPI + Uvicorn** on `127.0.0.1:8000`, authenticated via `X-Internal-Secret` (`requireInternalSecret`, never exposed to browser).
- **Providers (`app/core/llm.py`):** `OllamaProvider` (`llama3.2-local` at `127.0.0.1:11434`) is primary; `GeminiProvider` is optional fallback (`GEMINI_FALLBACK_ENABLED=false`).
- **Workflows:**
  - Single-turn: `ai-chat-summary`, `ai-student-profile-summary`, `ai-ngo-profile-summary`.
  - Hybrid deterministic + LLM: `ai-project-recommendations` (`recommendation_scorer.py` + LLM explanations).
  - Multi-agent CrewAI (`app/agents/crew/problem_scoper/`): `ai-problem-structure` (Community Requirements Analyst → Social Impact & Constraints Analyst → Pragmatic Technical Architect → Pydantic JSON synthesis, 130s Edge Function timeout).

### 4. Database & Storage (`supabase/migrations/`)
- **34 `public` tables** across 6 domains (see [EDUSOLVE_ER_DIAGRAM.md](file:///Users/pranav/.gemini/antigravity/brain/8f09927a-3766-494d-8e86-ff1219ec930c/EDUSOLVE_ER_DIAGRAM.md)).
- **Storage Buckets:** Public `project-covers`; private `workspace-files` (50 MiB), `message-attachments` (20 MiB), `organization-documents` (20 MiB) protected by `storage.objects` RLS + signed URLs.

---

## B. Full Requirement Mapping (Phases 1–5) & Responsibility Classification

Legend: **FE** = Frontend, **BE** = Backend, **HYB** = Hybrid, **REM** = Remove, **NEW** = New.

### Phase 1 — Authentication & Account Security
| ID | Requirement | Current Behavior & Files | Proposed Responsibility & Change | DB Changes? | Risks / Dependencies | Acceptance Criteria |
|---|---|---|---|---|---|---|
| `P1-01` | Remove Google sign-in/up | Mock buttons in `StudentLogin.tsx:233`, `StudentRegister.tsx:329` | **REM:** Remove Google OAuth buttons & mock callback | No | None | No Google sign-in/up buttons appear in UI |
| `P1-02` | Live password strength (Weak/Medium/Strong) + rules | Basic `minLength` check only | **FE:** Add live strength meter & checklist in `StudentRegister.tsx`, `NgoRegister.tsx`, `PasswordInput.tsx` | No | Keep UI consistent | Typing shows Weak/Medium/Strong + live rule checks |
| `P1-03` | Server-side password complexity | `supabase/config.toml` has no `password_requirements` / `minimum_password_length` | **BE:** Configure `[auth.password]` in `config.toml` (and Supabase Auth settings) for upper/lower/digit/symbol | Config only | Existing weak local test passwords remain valid unless reset | Weak passwords rejected by Auth server + client |
| `P1-04` | Free CAPTCHA (Google reCAPTCHA / Turnstile) + server verify | No CAPTCHA in `config.toml` or auth forms | **HYB (NEW):** Configure `[auth.captcha]` in Supabase Auth (or Edge Function siteverify) + widget on register/login/reset | Config / env keys | **Requires site/secret keys** (`RECAPTCHA_*` or Turnstile) | Invalid/missing CAPTCHA blocks signup/login server-side |
| `P1-05` | Email verification / OTP + resend, expiry, retry limits + gate protected routes | `EmailVerificationScreen.tsx` has `"Simulate Instant Verification"` button; `config.toml` omits `[auth.email] enable_confirmations = true` | **HYB:** Enable Supabase Auth native email confirmation/OTP (`verifyOtp` + `resend`), remove `"Simulate Instant Verification"`, gate protected routes on `email_confirmed_at` | Config only | Local Mailpit (`54324`) already captures emails; avoid custom duplicate OTP tables | Unverified accounts cannot access `/explore`, `/workspaces`, `/messages`, `/post-problem`; resend/expiry enforced by GoTrue |

### Phase 2 — UX Redesign, Simplification & Workspace Cleanup
| ID | Requirement | Current Behavior & Files | Proposed Responsibility & Change | DB Changes? | Risks / Dependencies | Acceptance Criteria |
|---|---|---|---|---|---|---|
| `P2-01` | Explore cards: remove large images, show problem + short desc + single View Details | `FeedPost.tsx` renders large cover banner, `View Details`, `I'm Interested`, `Save`, `Not Interested` | **FE:** Simplify `FeedPost.tsx` card layout; keep single primary `View Details` action | No | Coordinate with saved/dismissed workflows | Clean text-first cards; single `View Details` CTA |
| `P2-02` | Simplify search/filters; prioritize org name; pagination/Load More | `SharedProjectFeed.tsx` + `FeedFilters.tsx` load all projects client-side with skill/category/mode/duration chips | **HYB:** Move search + org-name priority + `range(from, to)` pagination / Load More to `projectService.ts` | Optional index (`organizations.display_name`) | Client-side filtering breaks above ~200 rows | Scales cleanly to 1,000+ projects via server pagination |
| `P2-03` | Remove duplicate UI/actions | `Modal.tsx` dual close buttons, redundant `Back`/`Home`/`Return to Public Homepage`, repeated Save/View buttons | **FE:** Audit and keep one canonical action per context (see Section C) | No | Check every modal caller | No duplicate close/navigation buttons |
| `P2-04` | Org edit published problem + delete own project (with confirm) | `project-update` rejects `completed`/`archived` (allows `published`!), no `project-delete` Edge Function or `DELETE` grant | **BE (NEW) + FE:** Add `project-delete` Edge Function (owner/manager auth; allow deleting `draft`/`published` with no workspace/reviews; block/archive if active workspace exists) + confirmation modal | No (uses existing FK `on delete restrict` safety) | `project_workspaces` & `project_reviews` restrict delete | Org can edit/delete own eligible projects; cannot delete another org's project |
| `P2-05` | Workspace Files & Team & History cleanup | Files, Tasks, Daily Progress, Manual Updates, and Invitations are now wired; `GitHub Activity` shows OAuth-not-configured alert; overlap between `Daily Progress` & `Activity` | **HYB:** Keep `Files` & `Team` (`Add Developer` CTA); clarify `Activity` (immutable system audit log) vs `Daily Progress` (developer check-ins); hide or clearly badge `GitHub` until OAuth configured | No | Preserve Batch 2–4 persistence | Clear separation of tabs; zero fake GitHub events |
| `P2-06` | Messaging calling UI removal | Already removed in prior task (`ChatArea.tsx`, `MessagesPage.tsx`, `WorkspaceHeader.tsx`) | **REM (Cleanup):** Delete orphaned `CallModal.tsx`, `IncomingCallDialog.tsx`, `callState` remnants | No | None | No dead call files remain |

### Phase 3 — Organization Model & AI-Assisted Project Creation
| ID | Requirement | Current Behavior & Files | Proposed Responsibility & Change | DB Changes? | Risks / Dependencies | Acceptance Criteria |
|---|---|---|---|---|---|---|
| `P3-01` | Plain-language AI project creation (problem + target date → full estimate) | `PostProblemPage.tsx` (1,405 lines) requires manual category, skills, team size, hours, work mode; `AiProblemStructureResponse` returns 7 fields | **HYB:** Extend CrewAI schema (`schemas.py` + `ai-problem-structure`) to suggest `expected_solution`, `developer_roles`, `suggested_team_size`, `estimated_duration_weeks`, `estimated_weekly_hours`, `recommended_work_mode`, `target_beneficiaries` + plain-language rationale + deterministic fallback when Ollama is down; **review-before-apply** UI | No (all map to existing `projects` columns) | Ollama 3B latency (~31s currently; keep <130s) | Non-technical org enters problem + target date, reviews AI estimates, edits, and publishes |
| `P3-02` | Broaden NGO → Organization model (NGO, School, College, Community Institution, Other) | `organizations` + `organization_registration_type` enum (`ngo_darpan`, `section_8_company`, `trust`, `society`, `other`); UI hardcodes `NGO` | **HYB:** Add `organization_type` (or extend registration types) + UI labels (`NGO` → `Organization` / `Partner`), update `create_organization` RPC & verification rules | **Yes** (additive migration for `organization_type` enum/column) | Must preserve existing `organization_members` & RLS | Schools/colleges/NGOs register with distinct verification tiers |

### Phase 4 — Codebase Structure & Maintainability
| ID | Requirement | Current Behavior | Proposed Change | DB Changes? |
|---|---|---|---|---|
| `P4-01` | Consolidate monoliths & remove unused/duplicate files | 3 files >1,100 lines (`PostProblemPage`, `StudentProfilePage`, `App.tsx`); 2 icon files; unused `CallModal`, `IncomingCallDialog`, `ConversationPlaceholderModal`, `chatData.ts`; duplicate `database/migrations` vs `supabase/migrations` | Split large pages into sub-components, move route definitions out of `App.tsx`, delete unused prototypes, keep `supabase/migrations` as single source of truth | No |

### Phase 5 — Messaging Security & Encryption
| ID | Requirement | Current Behavior | Proposed Change | DB Changes? |
|---|---|---|---|---|
| `P5-01` | Transport, at-rest, RLS, signed URLs, & E2EE evaluation | TLS in prod (HTTPS), Postgres/Storage encryption at rest, membership RLS on `conversations`/`messages`/`message_attachments`, 5-min signed URLs; **NOT E2EE** (plaintext readable by service-role for `ai-chat-summary` & `safety-report-create`) | **BE/Docs:** Document honest security model (TLS + encryption at rest + strict RLS + private buckets, **not E2EE**). Note that true E2EE would break server-side `ai-chat-summary`, moderation transcript review, and message search unless client-side opt-in/key-escrow is built | No |

---

## C. Duplicate Functionality Audit

| Page / Component | Duplicate Functionality | Why Redundant | Canonical Action to Keep | What to Remove |
|---|---|---|---|---|
| `ui/Modal.tsx:85,96` + callers (`TaskDetailsModal`, `ReportModal`, `PostProblemModal`) | Top-right `X` button + footer `Close`/`Done` button (+ second `!title` `X` branch) | Both call `onClose()` | Top-right `X` (plus `Escape` / backdrop) for info modals; `Cancel` only when paired with a destructive/submit CTA | Redundant standalone `Close` buttons in info modals |
| `FeedHeader.tsx`, `DashboardPreviewPlaceholder.tsx`, `ProjectDetailsView.tsx` | `EduSolve Home` logo, `Home` nav button, `Return to Public Homepage`, `Back to Project Feed` | `Home` / `Return to Public Homepage` both route inconsistently or overlap | Logo → role home (`/explore` or dashboard); explicit contextual `Back` only on detail subviews | `DashboardPreviewPlaceholder.tsx` prototype notice & `Return to Public Homepage` |
| `FeedPost.tsx` & `ProjectDetailsView.tsx` & `SharedProjectFeed.tsx` | `Save Project` bookmark + `View Details` + `I'm Interested` on both feed card and details view | Feed card becomes cluttered; Phase 2 asks for a clean feed card | Keep single `View Details` on feed card; keep `Save` & `Apply` inside `ProjectDetailsView` | Card-level `Save` / `I'm Interested` / `Not Interested` clutter (optional) |
| `NgoProfilePage.tsx` & `PostProblemPage.tsx` | Both list organization projects with `View Details` / `Edit` | Same org project list duplicated in two places | `PostProblemPage` (or dedicated `My Projects` view) for management; `NgoProfilePage` for public org showcase | Duplicate management controls on profile |
| `WorkspaceDailyProgressTab` vs `WorkspaceUpdatesTab` (`Activity`) | Both show chronological progress/status entries | Confusing overlap for users | `Daily Progress` = developer check-ins; `Project Activity` = automatic system audit log (`workspace_activity`) | Manual `Post Project Update` if `Daily Progress` covers check-ins (or rename `Updates` → `Audit Log`) |
| `src/components/icons.tsx` & `src/components/ui/icons.tsx` | Two separate icon wrapper files (`ui/icons.tsx` is 739 lines) | Split icon imports across components | Consolidate into one `src/components/icons.tsx` (or import directly from `lucide-react`) | Duplicate icon barrel file |

---

## D. Repository Structure Audit

### Current Top-Level Folders
- `frontend/` — React + Vite SPA (`src/components/`, `src/services/`, `src/contexts/`, `src/data/`, `src/lib/`, `src/theme/`)
- `supabase/` — **Active** Edge Functions (`supabase/functions/`, 30 functions), **active** migrations (`supabase/migrations/`, 5 SQL files), `config.toml`
- `ai-service/` — Python FastAPI + CrewAI + Ollama/Gemini service + pytest suite
- `database/` — **Duplicates** `supabase/migrations/` (`diff -rq` = identical) + holds `seeds/` (`seed_presentation_demo.mjs`, `reset_presentation_demo.mjs`)
- `backend/` — Contracts, design docs (`IMPLEMENTATION_STATUS.md`), tests (and legacy `backend/functions/` reference)

### Key Cleanup Targets
- **Monoliths to split:** `PostProblemPage.tsx` (1,405 lines), `StudentProfilePage.tsx` (1,345 lines), `App.tsx` (1,131 lines), `NgoProfilePage.tsx` (789 lines), `WorkspaceTasksTab.tsx` (783 lines), `workspaceService.ts` (671 lines).
- **Unused / orphaned files to remove (when approved):** `CallModal.tsx`, `IncomingCallDialog.tsx`, `ConversationPlaceholderModal.tsx`, `src/data/chatData.ts`, `DashboardPreviewPlaceholder.tsx`, `ProfileCompletionPlaceholder.tsx`.
- **Docs/migrations consolidation:** Keep `supabase/migrations/` as the single migration root (remove duplicate `database/migrations/` or symlink/document it as archive).

### Proposed Clean Target Structure (Conceptual)
- `frontend/src/features/{auth,feed,projects,applications,workspaces,messaging,profiles,safety}/` (co-locating feature components, hooks, and API calls)
- `frontend/src/shared/{components,lib,types}/`
- `supabase/{functions,migrations,config.toml}` (single backend source of truth)
- `ai-service/` (unchanged clean FastAPI layout)
- `database/seeds/` (local seed & reset scripts)

---

## E. Security Audit

| Area | Existing Protections | Missing / Gaps Identified |
|---|---|---|
| **Authentication & Passwords** | Supabase Auth JWTs; `requireAuth()` validates bearer tokens server-side; no `service_role` in `frontend/src/` | No server-side password complexity in `config.toml`; Google OAuth buttons are fake mocks; no CAPTCHA configured |
| **Email Verification** | `EmailVerificationScreen.tsx` UI exists | `config.toml` lacks `[auth.email] enable_confirmations = true`; screen retains `"Simulate Instant Verification"` bypass button; routes don't check `email_confirmed_at` |
| **RLS & Authorization** | All 34 tables have RLS enabled; `organizations` is `SELECT`-only for `authenticated` (`organization-update` validates `owner`/`manager`); `safety_reports`, `notifications`, `project_workspaces`, `messages` enforce strict membership | Demo/seed `pending_review` NGOs are hidden from student feed by RLS (expected, but needs clear presentation handling without weakening RLS) |
| **Storage & Signed URLs** | Private buckets (`workspace-files`, `message-attachments`, `organization-documents`) enforce folder-prefix membership (`<workspace_id>/...` or `<conversation_id>/...`) + 5-min signed URLs | None critical; maintain short TTL on signed URLs |
| **AI Context & Secrets** | `X-Internal-Secret` protects FastAPI; `GEMINI_FALLBACK_ENABLED=false`; no prompts/keys logged | No E2EE (service-role reads recent messages to power `ai-chat-summary` and moderation reports) |

---

## F. Organization Model Proposal (NGO → Multi-Type Organization)

| Option | Description | Pros | Cons / Trade-offs |
|---|---|---|---|
| **Option A (Recommended): Single `organizations` table + `organization_type` enum** | Add `organization_type` (`'ngo' \| 'school' \| 'college' \| 'community_institution' \| 'other'`) to `public.organizations`; keep `organization_members` & `projects.organization_id`; rename UI `NGO` → `Organization` | Zero breaking FK changes; preserves all 30 Edge Functions, RLS policies, and existing projects; supports type-specific verification rules (`ngo_darpan`/80G for NGOs, AISHE/UDISE/domain check for colleges/schools) | Requires additive migration + updating `create_organization` RPC & UI copy |
| **Option B: UI-only label change (`NGO` → `Organization`)** | Keep `organization_registration_type` as-is (`other` for schools/colleges) and only rename UI text | Zero DB migration | Cannot distinguish schools/colleges from NGOs for tailored verification or filtering |
| **Option C: Separate tables (`schools`, `ngos`)** | Split into multiple org tables | Strong type isolation | Breaks every FK (`projects`, `workspaces`, `conversations`, `organization_members`) and duplicates RLS |

**Verification Integrity Rule:** Fictional or newly registered organizations must default to `pending_review` / `not_submitted` and display an explicit `"Verification Pending"` or `"Demo Dataset"` badge — **never** auto-marked `verified`.

---

## G. AI Project Creation Proposal

- **Inputs from Organization (2–3 simple fields):**
  1. Plain-language problem description (`problem_statement`)
  2. Desired completion date (`target_completion_date` — converted to estimated weeks)
  3. Optional focus area / constraints
- **AI-Suggested Fields (Ollama `llama3.2-local` via CrewAI + deterministic fallback if AI unavailable):**
  - `suggested_title`, `short_description`, `expected_solution`, `objectives[]`, `required_skills[]`, `developer_roles[]`, `suggested_team_size` (`min`/`max`), `estimated_duration_weeks`, `estimated_weekly_hours`, `recommended_work_mode` (`remote`/`hybrid`/`onsite`), `target_beneficiaries`, `deliverables[]`, plus plain-language **`recommendation_rationale`** and advisory disclaimer.
- **Human Confirmation & Persistence:** Organization reviews every AI-suggested value in an editable preview card, can tweak/reject any field, and explicitly clicks **Save Draft** or **Publish** (`project-create` / `project-publish`).

---

## H. Recommended Implementation Sequence

1. **Batch A — Security & Auth Foundation (Phase 1):** Remove mock Google OAuth & `"Simulate Instant Verification"`, enable `[auth.email]` confirmations + password complexity in `config.toml` + live password strength UI, add CAPTCHA (once site/secret keys are provided), gate protected routes on verified email.
2. **Batch B — Organization Model & Project Deletion (Phase 3.2 + Phase 2.4):** Additive migration for `organization_type`, update `create_organization` RPC & registration UI, add `project-delete` Edge Function (owner/manager auth + workspace guard).
3. **Batch C — AI-Assisted Project Creation (Phase 3.1):** Extend CrewAI schema & fallback for full plain-language brief estimation + simplified `PostProblemPage` review-before-publish flow.
4. **Batch D — Feed, Modal & Workspace UX Cleanup (Phase 2):** Simplify `FeedPost` cards, add server-side Explore pagination + org-name search, deduplicate `Modal`/nav buttons, consolidate `Daily Progress` vs `Activity` labels.
5. **Batch E — Codebase Refactoring & Dead Code Removal (Phase 4):** Split 1,000+ line components, remove unused `CallModal`/`IncomingCallDialog`/`ConversationPlaceholderModal`/`chatData.ts` & duplicate `database/migrations/`, consolidate icon files.

---

## I. Regression Test Plan

Must pass after **every** batch:
1. **Auth & Isolation:** Developer (`demo.student@edusolve.test`) and Organization (`demo.ngo@edusolve.test`) login, session persistence on reload, route guards, unverified account restriction.
2. **Project Lifecycle:** Create draft → AI structure → edit → publish → delete eligible draft/published project (and reject delete on another org's project or active workspace).
3. **Discovery & Applications:** Search by org name, pagination, view details, submit application (`submit_project_application`), NGO review (`application-decision`), assign (`assign_project_to_student`).
4. **Workspace & Messaging:** Tasks CRUD (`create`/`update`/`delete`), file upload/signed download (`workspace-file-finalize`), daily progress (`workspace-progress-create`), team search & invites (`workspace-student-search`, `workspace-invitation-create`), messages + attachments (`message-attachment-finalize`), safety report/block (`safetyService`), notifications.
5. **AI & Build:** All 5 Ollama AI endpoints (zero live Gemini calls), `npx tsc --noEmit`, `npm run build`, `deno check`, and `pytest` in `ai-service/`.
