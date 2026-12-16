# EduSolve — Complete Codebase Cleanup & File Structure Audit
## Phase 4 — Step 1: Read-Only Inventory, Fragmentation Analysis & Cleanup Plan

**Date:** 2026-12-16  
**Branch:** `backend`  
**Audit Scope:** Strictly read-only inspection of the entire repository (`/Users/pranav/Documents/edusolve/EduSolve`). Zero application files were modified, moved, renamed, or deleted.

---

## A. Complete Repository File & Folder Counts

### Inventory Methodology
- Walked `/Users/pranav/Documents/edusolve/EduSolve` using Python `os.walk`, skipping `.DS_Store` and excluded dependency/cache/build directories: `node_modules` (1), `dist` (1), `.git` (1), `__pycache__` (9), and `.pytest_cache` (1).
- Categorized every remaining file by extension and path (`ts_tsx`, `js`, `py`, `sql`, `config`, `docs`, `test`, `scripts`, `generated_scratch`, `assets_or_generated`, `other`).

### Totals (Maintained / Inspected Tree)
- **Total Directories:** 87
- **Total Files:** 268

| Major Directory | Files | TS/TSX | JS | Python | SQL | Config | Docs | Tests | Generated / Temp / Other |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | :--- |
| **(root)** | 15 | 0 | 0 | 0 | 0 | 1 (`.gitignore`) | 14 (`README.md`, 13 audit/batch `.md`) | 0 | 0 |
| **`frontend/`** | 112 | 98 | 0 | 0 | 0 | 6 | 0 | 1 (`utils/passwordPolicy.test.ts` or similar) | 7 (5 root/env/docker + 1 `favicon.svg` + 1 `index.html`) |
| **`supabase/`** | 57 | 37 | 0 | 0 | 5 | 3 | 0 | 2 | 10 (`supabase/.temp/*`, `.branches/*`, `templates/confirmation.html`) |
| **`ai-service/`** | 52 | 0 | 0 | 33 | 0 | 3 | 5 | 9 | 7 (`edusolve_ai_service.egg-info/*` = 5, `.env`/`.gitignore` = 2) |
| **`database/`** | 28 | 0 | 2 (`.mjs` seeds) | 0 | 20 | 0 | 5 | 1 (`smoke_test.sql`) | 0 |
| **`backend/`** | 4 | 0 | 0 | 0 | 0 | 0 | 3 | 1 (`run_all_tests.mjs`) | 0 |
| **Total** | **268** | **135** | **2** | **33** | **25** | **13** | **27** | **13** | **24** |

*(Note: `node_modules/`, `frontend/dist/`, `.git/`, `__pycache__/`, and `.pytest_cache/` are excluded from the 268 count above.)*

---

## B. Current Folder Tree

```text
EduSolve/ (15 root files)
├── ai-service/ (5 files)
│   ├── app/ (2 files: __init__.py, config.py, main.py)
│   │   ├── agents/
│   │   │   ├── crew/problem_scoper/ (6 files)
│   │   │   └── single_turn/ (3 files)
│   │   ├── api/ (2 files)
│   │   │   └── v1/ (6 files)
│   │   ├── core/ (4 files)
│   │   ├── schemas/ (5 files)
│   │   └── services/ (3 files)
│   ├── edusolve_ai_service.egg-info/ (5 generated files)
│   └── tests/ (10 files)
├── backend/ (0 files)
│   ├── docs/ (3 files)
│   └── tests/ (1 file)
├── database/ (1 file: README.md)
│   ├── docs/ (5 files)
│   ├── functions/
│   │   ├── rpcs/ (9 files)
│   │   └── triggers/ (2 files)
│   ├── migrations/ (5 files — byte-identical copies of supabase/migrations/)
│   ├── seeds/ (6 files)
│   └── tests/ (1 file)
├── frontend/ (12 files)
│   ├── public/ (1 file: favicon.svg)
│   └── src/ (6 files: App.tsx, index.css, main.tsx, router.tsx, types.ts, vite-env.d.ts)
│       ├── components/ (1 file: icons.tsx)
│       │   ├── auth/ (19 files)
│       │   ├── chat/ (9 files)
│       │   ├── dashboard/ (1 file)
│       │   ├── feed/ (9 files)
│       │   ├── landing/ (7 files)
│       │   ├── layout/ (5 files)
│       │   ├── ngo/ (3 files)
│       │   ├── profile/ (2 files)
│       │   ├── ui/ (7 files)
│       │   └── workspace/ (11 files)
│       ├── contexts/ (1 file)
│       ├── data/ (4 files)
│       ├── lib/ (1 file)
│       ├── services/ (11 files)
│       ├── theme/ (1 file)
│       └── utils/ (1 file)
└── supabase/ (3 files: config.toml, .env.local, .test-tokens.local.json)
    ├── .branches/ (1 runtime file)
    ├── .temp/ (10 runtime files)
    ├── functions/
    │   ├── _shared/ (6 modules)
    │   └── <31 Edge Function directories>/index.ts (31 files)
    ├── migrations/ (5 files)
    └── templates/ (1 file: confirmation.html)
```

---

## C. Feature-Wise File Distribution

| Feature | Frontend | Backend (Edge Fns) | Database (SQL/RPC) | AI Service | Separation Justified? | Cleaner Arrangement |
| :--- | ---: | ---: | ---: | ---: | :--- | :--- |
| **Authentication** | 16 (`auth/*`, `AuthContext.tsx`, `authService.ts`) | 0 (Supabase GoTrue) | 1 (`handle_new_auth_user`) | 0 | Partially — 5 generic inputs (`Input`, `Select`, `Checkbox`, `PasswordInput`, `AlertBanner`) sit in `auth/` instead of `ui/`, and `DashboardPreviewPlaceholder.tsx` is dead. | Move 5 form primitives to `components/ui/`; delete `DashboardPreviewPlaceholder.tsx`; review `ProfileCompletionPlaceholder.tsx`. |
| **Developer Profile** | 2 (`StudentProfilePage.tsx`, `profileService.ts`) | 0 (RLS + `ai-student-profile-summary`) | `student_profiles`, `student_skills`, `student_portfolio_items`, `student_experiences`, `student_certifications` | 2 (`single_turn/profile_summary.py`, `schemas/profiles.py`) | Yes in count, but `StudentProfilePage.tsx` (1,237 lines) is oversized. | Extract `StudentProfileEditModal.tsx` from `StudentProfilePage.tsx`. |
| **Organization Profile** | 2 (`NgoProfilePage.tsx`, `profileService.ts`) | 1 (`organization-update`) | `organizations`, `organization_members`, `create_organization` RPC | 2 (`single_turn/profile_summary.py`, `schemas/profiles.py`) | Yes, though `NgoProfilePage.tsx` (772 lines) is large. | Extract `NgoProfileEditModal.tsx` if desired; keep service/Edge Function as-is. |
| **Project Creation & AI Structuring** | 4 (`PostProblemPage.tsx`, `AiPlanReviewPanel.tsx`, `projectService.ts`, `aiService.ts`) | 4 (`project-create`, `project-update`, `project-publish`, `ai-problem-structure`) | `projects` | 8 (`api/v1/problem.py`, `services/problem_structuring.py`, `crew/problem_scoper/*`) | `PostProblemPage.tsx` (1,425 lines) is oversized; `problem_structuring.py` (23 lines) is an unnecessary wrapper. | Split `PostProblemPage.tsx` into Form + Preview/AI stages; inline `problem_structuring.py` or merge with `problem.py`. |
| **Project Discovery (Feed & Details)** | 6 (`SharedProjectFeed.tsx`, `FeedFilters.tsx`, `FeedPost.tsx`, `FeedHeader.tsx`, `ProjectDetailsView.tsx`, `projectService.ts`) | 1 (`ai-project-recommendations`) | `projects`, `saved_projects`, `project_dismissals` | 3 (`api/v1/recommendations.py`, `recommendation_service.py`, `recommendation_scorer.py`) | Yes — clean separation; `FeedFilters` + `FeedPost` are well-scoped. | Remove unused `data/projects.ts` fallback once empty state is verified. |
| **Applications & Assignment** | 3 (`QuickApplyModal.tsx`, `ApplicationsModal.tsx`, `applicationService.ts`) | 1 (`application-decision`) | `submit_project_application`, `assign_project_to_student` RPCs | 0 | Yes — clean, minimal footprint. | Keep as-is. |
| **Messaging & Safety** | 8 (`MessagesPage.tsx`, `ChatArea.tsx`, `ChatConversationsList.tsx`, `ChatContextPanel.tsx`, `ChatAiPanel.tsx`, `AssignProjectDialog.tsx`, `SafetyModals.tsx`, `messageService.ts`, `safetyService.ts`) | 9 (`conversation-*`, `message-*`, `safety-report-create`, `user-block`, `user-unblock`, `ai-chat-summary`) | `conversations`, `messages`, `message_attachments`, `safety_reports`, `user_blocks` | 3 (`api/v1/chat.py`, `single_turn/chat_summary.py`, `schemas/chat.py`) | Mostly yes, but `CallModal.tsx`, `IncomingCallDialog.tsx`, `ConversationPlaceholderModal.tsx`, and `data/chatData.ts` are dead leftovers. | Delete dead calling/placeholder/mock files; optionally extract composer/attachment bar from `ChatArea.tsx` (635 lines). |
| **Notifications** | 2 (`NotificationBell.tsx`, `notificationService.ts`) | 2 (`notification-list`, `notification-mark-read`) | `notifications` | 0 | Yes — clean and minimal. | Keep as-is. |
| **Workspace, Tasks, Files & Team** | 12 (`MyWorkspacesPage.tsx`, `ProjectWorkspacePage.tsx`, `WorkspaceHeader.tsx`, `WorkspaceTabs.tsx`, 7 tab components, `workspaceService.ts`) | 8 (`workspace-*`) | `project_workspaces`, `project_members`, `workspace_tasks`, `workspace_files`, `progress_updates`, `workspace_activity`, `workspace_invitations` | 0 | Tab-per-component separation is logical, though `WorkspaceTasksTab.tsx` (779 lines), `WorkspaceFilesTab.tsx` (753 lines), and `workspaceService.ts` (671 lines) are large. | Extract modal subcomponents from Tasks/Files tabs; keep 1 file per tab. |

---

## D. Files Created or Modified During Development (Traceable via Git)

- **Committed baseline (`HEAD` `cd5c0c5`, plus `d44846f`, `f07c4e5`):**
  - Core schema (`supabase/migrations/202610290001..202612050002`), `database/` mirror, 30 Edge Functions, `ai-service/`, and imported `frontend/` were committed on `backend`.
- **Uncommitted working-tree additions (`??` in `git status`) from Batches 1–10:**
  - **12 Root Audit & Batch Report `.md` files:** `EDUSOLVE_MASTER_TRANSFORMATION_AUDIT.md`, `EDUSOLVE_LIVE_UI_UX_AUDIT.md`, `EDUSOLVE_TRANSFORMATION_BATCH_1_REPORT.md` through `BATCH_10_REPORT.md`.
  - **New Frontend Files:** `PasswordStrengthIndicator.tsx`, `ResetPasswordScreen.tsx`, `TurnstileWidget.tsx`, `dashboard/RoleDashboard.tsx`, `layout/AuthenticatedAppHeader.tsx`, `ngo/AiPlanReviewPanel.tsx`, `ngo/MyProjectsPage.tsx`, `utils/passwordPolicy.ts` (+ test).
  - **New Supabase Files:** `supabase/functions/project-delete/index.ts`, `supabase/templates/confirmation.html`.
- **Origin unknown from local Git alone:** Pre-existing prototype files imported in `cd5c0c5` (e.g., `CallModal.tsx`, `IncomingCallDialog.tsx`, `ExploreProjectsSection.tsx`, `data/chatData.ts`).

---

## E. Confirmed Unused and Unnecessary Files

Every file below was verified by searching all imports/references across `frontend/src/` and inspecting generated/runtime directories.

| File Path | Purpose | Lines | References | Problem | Classification | Recommendation | Evidence |
| :--- | :--- | ---: | :--- | :--- | :--- | :--- | :--- |
| `frontend/src/components/auth/DashboardPreviewPlaceholder.tsx` | Old Phase 2 scope notice placeholder | 127 | None | Replaced by `RoleDashboard.tsx` in Batch 4 | Unused | **Delete** | Zero references in `frontend/src/` |
| `frontend/src/components/chat/CallModal.tsx` | Prototype calling modal | 375 | None | Calling UI removed prior to Batch 1 | Unused (Abandoned Prototype) | **Delete** | Zero references in `frontend/src/` |
| `frontend/src/components/chat/IncomingCallDialog.tsx` | Prototype incoming call toast | 77 | None | Calling UI removed prior to Batch 1 | Unused (Abandoned Prototype) | **Delete** | Zero references in `frontend/src/` |
| `frontend/src/components/feed/ConversationPlaceholderModal.tsx` | Prototype chat modal | 168 | None | Replaced by real `MessagesPage` | Unused (Abandoned Prototype) | **Delete** | Zero references in `frontend/src/` |
| `frontend/src/components/feed/PostProblemModal.tsx` | Prototype problem post info modal | 108 | None | Replaced by `PostProblemPage.tsx` | Unused (Abandoned Prototype) | **Delete** | Zero references in `frontend/src/` |
| `frontend/src/components/landing/ExploreProjectsSection.tsx` | Old landing projects preview | 207 | None | Removed from landing page | Unused | **Delete** | Zero references in `frontend/src/` |
| `frontend/src/components/landing/FinalCtaSection.tsx` | Old landing CTA band | 74 | None | Removed from landing page | Unused | **Delete** | Zero references in `frontend/src/` |
| `frontend/src/components/landing/ProjectDetailModal.tsx` | Modal used only by `ExploreProjectsSection` | 192 | None | Orphaned after landing cleanup | Unused | **Delete** | Zero references in `frontend/src/` |
| `frontend/src/components/landing/TrustSafetySection.tsx` | Old landing trust band | 101 | None | Removed from landing page | Unused | **Delete** | Zero references in `frontend/src/` |
| `frontend/src/data/chatData.ts` | Mock chat threads | 283 | None | Replaced by real `messageService.ts` | Unused (Mock Data) | **Delete** | Zero references in `frontend/src/` |
| `frontend/src/theme/tokens.ts` | Standalone theme tokens object | 39 | None | Tailwind classes used directly instead | Unused | **Delete** | Zero references in `frontend/src/` |
| `ai-service/edusolve_ai_service.egg-info/*` (5 files) | Python packaging build metadata | 717 | None | Generated by `pip install -e .` | Generated Artifact | **Delete & gitignore** | Standard `.egg-info` build output |
| `supabase/.temp/*` (10 files) & `.branches/*` (1 file) | Local Supabase CLI runtime state | 21 | Supabase CLI | Runtime state; should stay gitignored | Generated Runtime | **Keep gitignored** | Regenerated by `supabase start` |

---

## F. Potential Duplicate Files & Folders

| Path(s) | Purpose | Lines | Problem | Classification | Recommendation | Evidence |
| :--- | :--- | ---: | :--- | :--- | :--- | :--- |
| `database/migrations/*.sql` (5 files) vs `supabase/migrations/*.sql` (5 files) | PostgreSQL migrations | 2,309 each | Exact byte-for-byte duplicates (`md5` match: `0be468ab`, `cbe75e1d`, `e480f464`, `53c4ee54`, `6c1b2cf8`) | Duplicate | **Archive or remove `database/migrations/`** after confirming Supabase CLI uses only `supabase/migrations/` | Identical MD5 hashes across all 5 files |
| `database/functions/rpcs/*.sql` (9) & `triggers/*.sql` (2) | Standalone SQL function definitions | 785 | All 11 functions already live inside `supabase/migrations/*.sql` | Duplicate (Reference Copy) | **Archive/document as reference** or keep only if explicitly maintained alongside migrations | Verified all 11 function names exist in `supabase/migrations/*.sql` |
| `frontend/src/components/icons.tsx` | Re-exports `./ui/icons` | 3 | Pure pass-through wrapper (`export * from './ui/icons'`) | Unnecessary Wrapper | **Delete** and update imports to `../ui/icons` (low priority) | 3-line re-export file |
| `EDUSOLVE_TRANSFORMATION_BATCH_1..10_REPORT.md` (10 root files) | Historical batch reports | 771 | Clutters repository root | Documentation Clutter | **Move** to `docs/reports/` after approval | 14 `.md` files in repo root |

---

## G. Files That Can Be Combined

1. **`ai-service/app/services/problem_structuring.py` (23 lines):** Only instantiates `ProblemScopingCrew(provider)` and calls `self.crew.kickoff(request)`. Can be removed by calling `ProblemScopingCrew` directly from `api/v1/problem.py`.
2. **`ai-service/app/api/v1/{chat,problem,profiles,recommendations}.py` (32–48 lines each):** Four tiny single-endpoint router files totaling 151 lines; can remain separate for domain clarity or be merged into `api/v1/endpoints.py` if preferred (optional).
3. **`frontend/src/services/index.ts` (6 lines):** Incomplete barrel exporting only 5 of 10 services; either remove it (direct imports are cleaner for tree-shaking) or export all services consistently.
4. **`frontend/src/router.tsx` (10 lines):** Tiny wrapper creating `createBrowserRouter([{ path: '*', Component: App }])`; can be inlined into `main.tsx`.

---

## H. Oversized Files That Should Be Split

| File Path | Lines | Responsibilities Mixed | Recommended Split |
| :--- | ---: | :--- | :--- |
| `frontend/src/components/ngo/PostProblemPage.tsx` | 1,425 | Plain-language prompt, AI structuring trigger, full structured form, org brief list, preview modal | Extract `PostProblemAiPrompt.tsx` and `PostProblemForm.tsx` |
| `frontend/src/App.tsx` | 1,374 | Route matching, auth redirects, feed/project/workspace/application state orchestration, 20+ screen branches | Extract `useAppData` / route-level containers (`AuthRoutes`, `AppRoutes`) |
| `frontend/src/components/profile/StudentProfilePage.tsx` | 1,237 | Read-only profile view, AI summary, 5-tab unified edit modal, privacy modal | Extract `StudentProfileEditModal.tsx` |
| `frontend/src/components/workspace/WorkspaceTasksTab.tsx` | 779 | Task table/filters, Add Task modal, Edit Task modal, Task Details modal | Extract `WorkspaceTaskModals.tsx` |
| `frontend/src/components/profile/NgoProfilePage.tsx` | 772 | Read-only org view, AI summary, Edit Organization modal | Extract `NgoProfileEditModal.tsx` |
| `frontend/src/components/workspace/WorkspaceFilesTab.tsx` | 753 | Files list/filter, multi-file upload queue modal, signed-URL preview modal | Extract `WorkspaceFileModals.tsx` |
| `frontend/src/services/workspaceService.ts` | 671 | Workspaces, tasks, files, progress, activity, invitations, student search | Optional split into `workspaceFilesService.ts` / `workspaceTasksService.ts` |
| `frontend/src/components/chat/ChatArea.tsx` | 635 | Message thread, attachments, quote reply, safety menu triggers | Extract `MessageComposer.tsx` |
| `ai-service/app/core/llm.py` | 629 | Base interface, `MockLLMProvider`, `GeminiProvider`, `OllamaProvider`, factory | Split into `core/llm/base.py`, `gemini.py`, `ollama.py`, `mock.py` |
| `frontend/src/components/dashboard/RoleDashboard.tsx` | 621 | Both Developer Dashboard and Organization Dashboard in one file | Split into `DeveloperDashboard.tsx` and `OrganizationDashboard.tsx` |

---

## I. Backend and Edge Function Analysis

- **31 Edge Functions (`supabase/functions/*/index.ts`):** Every single one of the 31 functions is actively referenced by `frontend/src/`:
  - **AI (5):** `ai-chat-summary`, `ai-ngo-profile-summary`, `ai-problem-structure`, `ai-project-recommendations`, `ai-student-profile-summary`
  - **Projects (5):** `project-create`, `project-update`, `project-publish`, `project-close`, `project-delete`
  - **Applications & Orgs (2):** `application-decision`, `organization-update`
  - **Messaging & Safety (8):** `conversation-create`, `conversation-list`, `message-send`, `message-list`, `message-mark-read`, `message-attachment-finalize`, `safety-report-create`, `user-block`, `user-unblock` (9 total)
  - **Notifications (2):** `notification-list`, `notification-mark-read`
  - **Workspaces (8):** `workspace-task-create`, `workspace-task-update`, `workspace-task-delete`, `workspace-file-finalize`, `workspace-progress-create`, `workspace-activity-create`, `workspace-invitation-create`, `workspace-student-search`
- **6 Shared Modules (`supabase/functions/_shared/`):** All 6 are actively imported (`auth.ts`, `cors.ts`, `errors.ts`, `supabaseClient.ts` in 31/31; `validation.ts` in 28/31; `aiClient.ts` in 5/5 AI functions). **No reorganization needed.**
- **`backend/` Directory (4 files):** Contains only 3 legacy docs (`README.md`, `BACKEND_ARCHITECTURE.md`, `IMPLEMENTATION_STATUS.md`) and `tests/run_all_tests.mjs`. All actual backend runtime code lives in `supabase/functions/` and `ai-service/`. Move `backend/tests/run_all_tests.mjs` and docs into `docs/` / `tests/` or clearly document `backend/` as legacy test/doc wrapper.

---

## J. Database and Migration Analysis

- **`supabase/migrations/` (5 files, 2,309 lines):** Authoritative migration chain used by `supabase start` / `supabase db`. **Must remain untouched and in-place.**
- **`database/migrations/` (5 files, 2,309 lines):** Exact MD5-identical duplicate of `supabase/migrations/`. Redundant copy; archive or delete only after verifying no external scripts depend on `database/migrations/`.
- **`database/functions/` (11 SQL files):** Reference copies of RPCs/triggers already defined in `supabase/migrations/`. Useful as readable reference, or can be archived into `docs/database-reference/` if not maintained in sync.
- **`database/seeds/` (6 files) & `database/tests/smoke_test.sql`:** Actively used for local & presentation demo seeding/resetting (`seed_presentation_demo.mjs`, `reset_presentation_demo.mjs`). **Preserve.**

---

## K. AI-Service Structure Analysis

- **Strengths:** Clean separation between `api/v1/`, `agents/crew/problem_scoper/`, `agents/single_turn/`, `schemas/`, and `tests/` (9 well-scoped test files).
- **Issues:**
  - `ai-service/edusolve_ai_service.egg-info/` (5 generated files) is sitting in the working tree.
  - `app/services/problem_structuring.py` (23 lines) is an unnecessary pass-through wrapper.
  - `app/core/llm.py` (629 lines) combines 4 provider implementations in one file.
  - `app/agents/crew/problem_scoper/` has 6 small files (`__init__.py`, `adapter.py`, `agents.py`, `crew.py`, `schemas.py`, `tasks.py`), which is standard for CrewAI and readable as-is.

---

## L. Proposed Target Folder Structure

```text
EduSolve/
├── README.md
├── docs/
│   ├── audits/                  # EDUSOLVE_*_AUDIT.md, database/docs/*, backend/docs/*
│   └── batch-reports/           # EDUSOLVE_TRANSFORMATION_BATCH_*_REPORT.md
├── frontend/
│   └── src/
│       ├── components/
│       │   ├── auth/            # Login, Register, Verification, Password Reset, Turnstile
│       │   ├── chat/            # MessagesPage, ChatArea, Conversations, Context, AI, Safety
│       │   ├── dashboard/       # DeveloperDashboard, OrganizationDashboard
│       │   ├── feed/            # SharedProjectFeed, FeedHeader, Filters, Post, Details, Apply
│       │   ├── landing/         # HeroSection, HowItWorksSection, BothSidesSection
│       │   ├── layout/          # AuthenticatedAppHeader, Navbar, Footer, RoleModal, PolicyModal
│       │   ├── ngo/             # MyProjectsPage, PostProblemPage (+ split form/AI), AiPlanReviewPanel
│       │   ├── profile/         # StudentProfilePage (+ EditModal), NgoProfilePage
│       │   ├── ui/              # Button, Card, Modal, Badge, SkillTag, NotificationBell, icons, Input/Select/Checkbox/AlertBanner
│       │   └── workspace/       # MyWorkspacesPage, ProjectWorkspacePage, Header, Tabs, 7 tab views
│       ├── contexts/            # AuthContext.tsx
│       ├── lib/                 # supabase.ts
│       ├── services/            # api, auth, project, application, workspace, message, notification, profile, safety, ai
│       └── utils/               # passwordPolicy.ts
├── supabase/
│   ├── config.toml
│   ├── functions/               # _shared/ (6) + 31 deployed Edge Functions
│   ├── migrations/              # 5 authoritative SQL migrations
│   └── templates/               # confirmation.html
├── database/
│   ├── seeds/                   # Presentation demo seed/reset scripts + SQL seeds
│   └── tests/                   # smoke_test.sql
└── ai-service/
    ├── app/
    │   ├── api/v1/              # FastAPI routers
    │   ├── agents/              # crew/problem_scoper + single_turn
    │   ├── core/                # config, logging, security, llm/ (split providers)
    │   ├── schemas/             # Pydantic request/response models
    │   └── services/            # recommendation_service + scorer
    └── tests/                   # 9 pytest suites
```

---

## M. Exact File-by-File Cleanup Recommendations (Summary)

- **Delete after approval (16 files):**
  - 11 confirmed dead frontend files (`DashboardPreviewPlaceholder.tsx`, `CallModal.tsx`, `IncomingCallDialog.tsx`, `ConversationPlaceholderModal.tsx`, `PostProblemModal.tsx`, `ExploreProjectsSection.tsx`, `FinalCtaSection.tsx`, `ProjectDetailModal.tsx`, `TrustSafetySection.tsx`, `data/chatData.ts`, `theme/tokens.ts`).
  - 5 generated `ai-service/edusolve_ai_service.egg-info/*` files (and add `*.egg-info/` to `ai-service/.gitignore`).
- **Delete / inline tiny wrappers (3 files):** `frontend/src/components/icons.tsx`, `frontend/src/services/index.ts`, `ai-service/app/services/problem_structuring.py`.
- **Move (18+ files):**
  - Move 13 root audit/batch `.md` files into `docs/audits/` and `docs/batch-reports/`.
  - Move 5 generic form UI primitives (`AlertBanner.tsx`, `Checkbox.tsx`, `Input.tsx`, `PasswordInput.tsx`, `Select.tsx`) from `components/auth/` to `components/ui/`.
- **Archive / remove duplicate SQL copies (16 files):**
  - Remove/archive `database/migrations/` (5 identical copies of `supabase/migrations/`) and archive `database/functions/` (11 reference SQLs) once confirmed unused by scripts.
- **Keep as-is:** All 31 `supabase/functions/`, all 6 `_shared/` modules, all 5 `supabase/migrations/`, all `database/seeds/`, and all `ai-service/tests/`.

---

## N. Estimated File Count Before vs. After Cleanup

| Layer | Current Files | Confirmed Unused / Generated | Duplicates / Wrappers Removed | Split Additions (Readability) | Estimated After Cleanup |
| :--- | ---: | ---: | ---: | ---: | ---: |
| **Root & Docs** | 15 (+8 in `backend/`/`database/docs`) | 0 | 0 (moved to `docs/`) | 0 | ~22 (organized under `docs/`) |
| **Frontend** | 112 | -11 | -2 (`icons.tsx`, `services/index.ts`) | +6 (splitting >700-line files) | **~105** |
| **Supabase** | 57 (46 maintained + 11 `.temp`/`.branches`) | 0 | 0 | 0 | **46 maintained** |
| **Database** | 28 | 0 | -16 (`database/migrations` + `functions` reference copies) | 0 | **12** (seeds + tests + README) |
| **AI Service** | 52 | -5 (`.egg-info`) | -1 (`problem_structuring.py`) | +3 (`core/llm/*` split) | **~49** |
| **Backend (`backend/`)** | 4 | 0 | -3 (merged into `docs/`) | 0 | **1** (or moved to `tests/`) |
| **Total Maintained** | **268** | **-16** | **-22** | **+9** | **~239** |

---

## O. Risks and Dependencies

1. **Migration tools:** Verify `supabase db` / CI scripts only read `supabase/migrations/` before removing `database/migrations/`.
2. **Import paths:** Moving `AlertBanner`, `Checkbox`, `Input`, `PasswordInput`, `Select` from `components/auth/` to `components/ui/` requires updating imports in `auth/*` and `ProjectWorkspacePage.tsx`; run `npx tsc --noEmit` immediately after.
3. **Sample fallback imports:** `data/projects.ts`, `data/profiles.ts`, and `data/workspaceData.ts` are still imported as initial fallback state in `App.tsx`, `SharedProjectFeed.tsx`, `StudentProfilePage.tsx`, `NgoProfilePage.tsx`, and `ProjectWorkspacePage.tsx` — do **not** delete those 3 files until fallback references are intentionally removed.
4. **Python editable install:** Deleting `edusolve_ai_service.egg-info/` may require adding `*.egg-info/` to `.gitignore` so `pip install -e .` doesn't re-track it.

---

## P. Recommended Cleanup Sequence (After Approval)

1. **Phase A (Zero-risk deletions):** Delete the 11 confirmed unreferenced `frontend/src/` files + `edusolve_ai_service.egg-info/*`; run `npx tsc --noEmit && npm run build`.
2. **Phase B (Docs & Duplicate SQL):** Move root `.md` reports into `docs/`; remove `database/migrations/` duplicate copies after verifying `supabase status` / `supabase db diff`.
3. **Phase C (UI primitives & small wrappers):** Move 5 form primitives to `components/ui/`; inline `icons.tsx`, `services/index.ts`, `problem_structuring.py`; run `npx tsc --noEmit`, `npm run build`, and `pytest`.
4. **Phase D (Oversized file splits):** Split `PostProblemPage.tsx`, `StudentProfilePage.tsx`, `RoleDashboard.tsx`, `App.tsx`, and `ai-service/app/core/llm.py` one by one with full regression testing after each split.

---

**Audit complete. No files were modified, moved, or deleted. Waiting for your approval before making any repository changes.**
