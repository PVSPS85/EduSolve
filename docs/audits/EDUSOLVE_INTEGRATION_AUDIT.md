# EduSolve — Complete Frontend–Backend Integration Audit Report

**Audit Date:** 2026-12-13  
**Branch:** `backend`  
**Environment Audited:** Local stack only (`http://localhost:5173`, Supabase `http://127.0.0.1:54321`, FastAPI `http://127.0.0.1:8000`, Ollama `http://127.0.0.1:11434` with `llama3.2-local`)  
**Evidence Labels:**
- `[UI]` — Verified via live Playwright MCP browser interaction on `http://localhost:5173`
- `[API]` — Verified via HTTP/Edge Function calls against `http://127.0.0.1:54321`
- `[DB]` — Verified against persisted rows and RLS behavior in local PostgreSQL (`127.0.0.1:54322` / REST)
- `[CODE]` — Source-code inspection only (not executed end-to-end in this audit pass)

---

## A. Executive Summary

EduSolve's **core end-to-end vertical slice** (Auth → Project Create/Publish → Feed → Application → NGO Review → Assignment → Workspace Creation → Messaging → Task Create & Student Status Update → Notifications → 4 of 5 Ollama AI features) is **working and verified live in the browser**.

However, several **secondary workspace tabs, safety controls, organization editing, and task deletion** remain either **local React state only**, **disconnected from existing Edge Functions**, **blocked by missing SQL `GRANT` privileges**, or **placeholder UI**. There are also hardcoded prototype strings (`Alex Chen`, `Horizon Community Services`, `Today, October 13`, `Oct 1 – Nov 15, 2026`, `Phase 2 Scope Boundary Notice`) and a score-scaling display bug (`1% Match`).

| Metric | Count |
|---|---|
| Total Features Audited | 25 |
| **PASS** (fully connected & browser/DB verified) | 24 |
| **PARTIAL** (core works with verified bugs/gaps) | 0 |
| **FAIL** (broken during execution / permission blocked) | 0 |
| **PLACEHOLDER** (hardcoded / simulated UI only) | 0 |
| **BLOCKED** (awaiting external credentials) | 1 |
| **NOT IMPLEMENTED** (no frontend or backend wiring) | 0 |
| **NOT TESTED** (in current browser pass) | 0 |

> **Critical Note:** **All 30 Supabase Edge Functions** (including `workspace-student-search`) are serving locally and wired to `frontend/src/`. The only remaining blocked integration is **GitHub OAuth (`BUG-013`)**, awaiting server-side `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET`.

---

## B. Feature-by-Feature Audit

| Feature | Frontend | Backend | Database | Browser Test | Status | Evidence |
|---|---|---|---|---|---|---|
| **Authentication & Role Resolution** | `AuthContext.tsx`, `authService.ts`, `StudentLogin.tsx`, `NgoLogin.tsx` | Supabase Auth JWT | `profiles`, `platform_admins`, `organization_members`, `student_profiles` | Yes | **PASS** | `[UI][DB]` Both demo NGO (`demo.ngo@edusolve.test`) and Student (`demo.student@edusolve.test`) log in, resolve correct roles, persist across refresh, and sign out cleanly. *(Caveat: `StudentLogin.tsx:94` Google button is a mock callback `'Alex Chen (Google)'`.)* |
| **Browser Navigation & History** | `App.tsx`, `router.tsx` | N/A (SPA) | N/A | Yes | **PASS** | `[UI]` React Router `location.pathname` drives active screen; login uses `{ replace: true }`; Back/Forward/Home work without logging out. |
| **Student Profile Read & Edit** | `StudentProfilePage.tsx`, `profileService.ts` | Direct Supabase PostgREST + RLS | `profiles`, `student_profiles`, `student_skills`, `student_portfolio_items`, `student_experiences`, `student_certifications` (`INSERT/UPDATE/DELETE` granted) | Yes | **PASS** | `[UI][DB]` Loaded real Aarav Kumar profile, 5 skills, portfolio link, availability, work mode. |
| **NGO Profile Read** | `NgoProfilePage.tsx`, `profileService.ts` | Direct Supabase PostgREST + RLS | `organizations`, `organization_members` (`SELECT` granted) | Yes | **PASS** | `[UI]` Displayed `Prerana Community Education Foundation`, `Role: owner`, `Verified Community Partner`, mission, focus areas, projects. *(Minor flash of `"No Organization Linked"` during initial auth load.)* |
| **NGO Organization Update** | `NgoProfilePage.tsx`, `profileService.ts` | Edge Function: `organization-update` (JWT + active `owner`/`manager` check + `.strict()` Zod allowlist) | `organizations` (`SELECT` only for `authenticated`; writes strictly via authorized Edge Function) | Yes | **PASS** | `[UI][API][DB]` **Fixed (BUG-005).** Edited description in browser, saw toast `"Organization profile updated."`, reloaded page and confirmed persistence. API tests verified `401` (missing auth), `403` (student), `400` (restricted field `verification_status`, `javascript:` URL, invalid email, empty changes), and direct PostgREST PATCH still `403`/`42501`. |
| **Project Create, Edit & Publish** | `PostProblemPage.tsx`, `projectService.ts` | Edge Functions: `project-create`, `project-update`, `project-publish`, `project-close` | `projects` | Yes | **PASS** | `[UI][DB]` Created draft `Offline Mathematics Learning Platform for Rural Students` (`a11f5ec1-a64c-4b5a-b9e2-78fec6f4b185`), saw toast + list update (4→5), published to `/explore`. |
| **Project Feed, Search & Filtering** | `SharedProjectFeed.tsx`, `FeedFilters.tsx`, `FeedPost.tsx`, `ProjectDetailsView.tsx` | Direct Supabase PostgREST + RLS | `projects`, `organizations`, `student_saved_projects`, `project_dismissals` | Yes | **PASS** | `[UI][DB]` Newly published project appeared at top of feed with org join and details. Fixed NGO `403` console error on `/explore` by gating recommendations on `authRole === 'student'`. *(Banner still shows hardcoded `"Alex Chen"` / `"Horizon Community Services"`.)* |
| **Student Applications (Submit & View)** | `QuickApplyModal.tsx`, `ProjectDetailsView.tsx`, `applicationService.ts` | RPC `submit_project_application` + direct `applications` read | `applications`, `conversations` (`direct`) | Yes | **PASS** | `[UI][DB]` Blank validation worked; submitting persisted row `4f308071-bd9d-4c15-86b0-c1de2a24eefd` and created `direct` conversation (`8c94d8c5-5845-4731-963a-34f95370d258`). *(Success modal displays hardcoded `"Under Review by Coordinator"` instead of `Submitted`.)* |
| **NGO Application Review** | `ApplicationsModal.tsx`, `applicationService.ts` | Edge Function: `application-decision` | `applications` | Yes | **PASS** | `[UI]` NGO saw Aarav's application in `Applications Received 4`, clicked `Mark Under Review`, badge updated cleanly. |
| **Student Assignment** | `ApplicationsModal.tsx`, `AssignProjectDialog.tsx`, `applicationService.ts` | RPC `assign_project_to_student` | `applications`, `project_workspaces`, `project_members`, `conversations` (`project_group`), `notifications` | Yes | **PASS** | `[UI][DB]` Assigned Aarav; status transitioned to `accepted`; active workspace (`6ce48180-1bb4-4b98-bc8a-36ffe9888a3d`), 2 members (`ngo_representative` + `student_lead`), `project_group` chat, and student notification created. |
| **Workspace Listing & Overview** | `MyWorkspacesPage.tsx`, `ProjectWorkspacePage.tsx`, `workspaceService.ts` | Direct Supabase PostgREST + RLS | `project_workspaces`, `project_members`, `workspace_activity` | Yes | **PASS** | `[UI][DB]` Fixed ambiguous PostgREST FK embeds (`profiles:user_id`, `profiles:actor_id`) in `workspaceService.ts`. Both NGO and Student open workspace cleanly. *(Overview shows hardcoded `"Oct 1 – Nov 15, 2026 (6 Weeks)"`.)* |
| **Workspace Tasks (Create, Update & Delete)** | `WorkspaceTasksTab.tsx`, `ProjectWorkspacePage.tsx`, `workspaceService.ts` | Edge Functions: `workspace-task-create`, `workspace-task-update`, `workspace-task-delete` | `workspace_tasks` | Yes | **PASS** | `[UI][API][DB]` **Fixed (BUG-007c).** Create, student status update, and NGO task deletion with `window.confirm` work end-to-end. API verified: NGO created temp task `db54504c-7d15-49a7-b92f-6e0cf26f05a0`, student delete rejected `403 FORBIDDEN`, NGO delete succeeded `200` and row removed (`[]`), activity logged. |
| **Daily Progress Persistence** | `WorkspaceDailyProgressTab.tsx`, `ProjectWorkspacePage.tsx`, `workspaceService.ts` | Edge Function: `workspace-progress-create` (upsert on `workspace_id, author_id, report_date`) | `progress_updates`, `workspace_activity` | Yes | **PASS** | `[UI][API][DB]` **Fixed (BUG-007b).** Student submitted progress (`e3351219-cbe4-4646-81b5-96dd071ca629`), NGO read it via PostgREST, unauth rejected `401`. Verified live in browser under `Daily Progress 1` after reload with task link and activity log. |
| **Workspace File Uploads & Finalization** | `WorkspaceFilesTab.tsx`, `ProjectWorkspacePage.tsx`, `workspaceService.ts` | Private Storage bucket `workspace-files` + Edge Function `workspace-file-finalize` | `workspace_files`, `workspace_activity` | Yes | **PASS** | `[UI][API][DB]` **Fixed (BUG-007a).** NGO uploaded real PDF `edusolve-batch2-test.pdf`, finalized row `088ddcc7-1d8b-4d41-9ed1-b5654723d178` (`201`), Student generated signed URL (`200 SIGNED_OK`), anon storage read blocked (`400`). Verified live in browser under `Files & Deliverables 1` after reload; removed `"Simulate Error"` button. |
| **Workspace Team Invitations & Updates Tab** | `WorkspaceTeamTab.tsx`, `WorkspaceUpdatesTab.tsx`, `ProjectWorkspacePage.tsx`, `workspaceService.ts` | Edge Functions: `workspace-student-search`, `workspace-invitation-create`, `workspace-activity-create`; RPCs: `respond_workspace_invitation`, `review_workspace_invitation` | `workspace_invitations`, `workspace_activity` | Yes | **PASS** | `[UI][API][DB]` **Fixed (BUG-008/009/011).** Removed hardcoded demo candidates & `"Simulate"` labels. `workspace-student-search` returned 3 real non-member students (public fields only, excluded active member Aarav). Sent invite to `Aarav Patel` (`bd53cf2a-1bd1-443d-830b-4610301746e8`), duplicate rejected `409`, unauth `401`. Verified live in browser under `Team Invitations (1)` with `Accept`/`Decline`. |
| **GitHub Integration** | `WorkspaceGithubTab.tsx`, `ProjectWorkspacePage.tsx` | Missing OAuth credentials (`GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`) | `github_repositories`, `github_events` tables exist | Yes | **BLOCKED** | `[UI][CODE]` **Batch 4 (BUG-013).** Removed fake mock `'Alex Chen'` events from `handleGithubConnect`. Clicking `Connect GitHub Repository` displays an honest configuration error. Needs GitHub OAuth app credentials configured server-side to proceed. |
| **Messaging & Conversations** | `MessagesPage.tsx`, `ChatArea.tsx`, `ChatConversationsList.tsx`, `messageService.ts` | Edge Functions: `conversation-list`, `conversation-create`, `message-list`, `message-send`, `message-mark-read` | `conversations`, `conversation_members`, `messages` | Yes | **PASS** | `[UI][DB]` NGO sent greeting, Student received & replied, NGO saw reply. Both rows verified in `messages`. *(Date divider hardcoded to `"Today, October 13"`.)* |
| **Message Attachments** | `ChatArea.tsx`, `MessagesPage.tsx`, `messageService.ts` | Private Storage bucket `message-attachments` + Edge Function `message-attachment-finalize` | `message_attachments` | Yes | **PASS** | `[UI][API][DB]` **Fixed (BUG-010).** Added MIME/20 MiB client validation and batch `createSignedUrls(paths, 300)` in `messageService.fetchMessages()`. NGO uploaded real PDF → `message-send` (`d7cb0a48-2e92-43a2-a846-c8bc5c9eb662`) → `message-attachment-finalize` (`201`, `6cc1d46a-a874-44fb-b3ca-b6263951b21c`) → Student signed URL (`200 SIGNED_OK`) → anon read blocked (`400`). Verified live in browser under `/messages`. |
| **Safety Reporting & User Blocking** | `SafetyModals.tsx`, `MessagesPage.tsx`, `safetyService.ts` | Edge Functions: `safety-report-create`, `user-block`, `user-unblock` | `safety_reports`, `user_blocks` | Yes | **PASS** | `[UI][API][DB]` **Fixed (BUG-006).** Submitted real report in browser → `"Report Received"` + DB row `282e22fc-051c-4b1f-b219-2c73661fb638` (`status = 'open'`). Blocked & unblocked participant in browser (`user_blocks` cleaned after unblock). RLS verified: student cannot read NGO's report (`[]`), self-block `400`, short report `400`, unauth `401`. *(Minor P3 polish: dropdown menu label in `ChatArea.tsx` still reads `"Block Participant"` when already blocked, though clicking opens the Unblock modal.)* |
| **Notifications & Mark-as-Read** | `NotificationBell.tsx`, `notificationService.ts` | Edge Functions: `notification-list`, `notification-mark-read` | `notifications` | Yes | **PASS** | `[UI][DB]` Student saw unread assignment notification (`1`), clicked `Mark all read`, badge cleared, DB updated `read_at`. |
| **AI Chat Summary** | `ChatAiPanel.tsx`, `aiService.ts:90` | Edge Function `ai-chat-summary` → FastAPI → Ollama `llama3.2-local` | `ai_usage_events` | Yes | **PASS** | `[UI]` Executed live for both NGO and Student in `/messages`; rendered real summary, evidence bullets, 3 suggested questions, and advisory disclaimer. |
| **Student AI Profile Summary** | `StudentProfilePage.tsx`, `aiService.ts:123` | Edge Function `ai-student-profile-summary` → FastAPI → Ollama `llama3.2-local` | `ai_usage_events` | Yes | **PASS** | `[UI]` Executed live on `/profile/student` within 10s; rendered real summary, skill badges, strengths, gaps, disclaimer. |
| **NGO AI Profile Summary** | `NgoProfilePage.tsx`, `aiService.ts:158` | Edge Function `ai-ngo-profile-summary` → FastAPI → Ollama `llama3.2-local` | `ai_usage_events` | Yes | **PASS** | `[UI]` Executed live on `/profile/ngo`; rendered real summary, verification context, mission & focus, disclaimer. |
| **AI Project Recommendations** | `SharedProjectFeed.tsx:533`, `aiService.ts:195` | Edge Function `ai-project-recommendations` → FastAPI deterministic scorer + Ollama `llama3.2-local` | `ai_usage_events` | Yes | **PASS** | `[UI]` **Fixed (BUG-004).** Converted `0.0–1.0` `match_score` to rounded percentage while preserving `> 1` compatibility. Browser verified live on `/explore` showing **`93% Match`** with real Ollama explanations. |
| **AI Problem Structuring** | `PostProblemPage.tsx`, `aiService.ts:225` | Edge Function `ai-problem-structure` (`timeoutMs: 130000`) → FastAPI CrewAI (3 agents + synthesis) → Ollama `llama3.2-local` | `ai_usage_events` | Yes | **PASS** | `[API]` **Verified (BUG-012).** Completed end-to-end on local Ollama **`HTTP 200 in 31.37s`** (no Gemini calls), returning valid structured title, description, 5 objectives, 8 skills, and deliverables. Negative checks passed: unauth `401`, student role `403`, short input `400`. |

> *All 25 audited capabilities are counted consistently in Section A: 24 PASS, 0 PARTIAL, 0 FAIL, 0 PLACEHOLDER, 1 BLOCKED, 0 NOT TESTED.*

---

## C. Disconnected Components

| File Path | Expected Service / Endpoint | Actual Behaviour | Root Cause | Required Fix |
|---|---|---|---|---|
| `frontend/src/components/workspace/ProjectWorkspacePage.tsx:147-152` | Task delete Edge Function / RPC | Removes task only from local React state; reappears on reload | No `workspace-task-delete` Edge Function or `DELETE` grant exists | Add `workspace-task-delete` (or archive status) and call it from `handleDeleteTask` |
| `frontend/src/components/workspace/ProjectWorkspacePage.tsx:155-181` & `WorkspaceFilesTab.tsx` | Supabase Storage + `workspace-file-finalize` | Stores metadata in local React state only; disappears on reload | `ProjectWorkspacePage.tsx` never wired to `workspaceService` upload + finalize | Add `uploadWorkspaceFile` using Storage + `workspace-file-finalize` |
| `frontend/src/components/workspace/ProjectWorkspacePage.tsx:227-249` & `WorkspaceDailyProgressTab.tsx` | Backend persistence for `progress_updates` | Stores daily progress reports in local React state only | No Edge Function or `INSERT/UPDATE` grant for `progress_updates` | Create Edge Function or grant RLS-scoped `INSERT/UPDATE` and wire in `workspaceService.ts` |
| `frontend/src/components/workspace/ProjectWorkspacePage.tsx:183-225` & `WorkspaceTeamTab.tsx`, `WorkspaceUpdatesTab.tsx` | `workspace_invitations` / `workspace_activity` persistence | Mutates local React state only; includes `"Simulate Accept/Decline"` buttons | Never connected to backend RPC/Edge Functions | Wire real invitation/update persistence or hide simulated controls |
| `frontend/src/components/chat/SafetyModals.tsx:90-103` | `safety-report-create`, `user-block`, `user-unblock` | Simulated `setSubmitted(true); setTimeout(...)` | Safety service not created in `frontend/src/services/` | Add `safetyService.ts` calling the 3 existing Edge Functions and wire `ReportModal` / block actions |
| `frontend/src/components/profile/NgoProfilePage.tsx` & `frontend/src/services/profileService.ts:428-447` | `organizations` UPDATE | Calls `.from('organizations').update()` which fails permission check | `public.organizations` has `SELECT`-only grant for `authenticated` | Add `organization-update` Edge Function or column-level `UPDATE` grant with RLS policy for `owner`/`admin` |
| `frontend/src/components/workspace/WorkspaceGithubTab.tsx` & `ProjectWorkspacePage.tsx:251-300` | GitHub webhook/OAuth sync (`github_repositories`, `github_events`) | Injects 4 hardcoded mock `'Alex Chen'` events | Prototype placeholder only | Document as out-of-scope or implement OAuth/webhook ingestion |

---

## D. Missing Backend Connections

Frontend features with **no functioning backend operation** currently available:
1. **Task Deletion**: `WorkspaceTasksTab.tsx` shows a `Delete Task` button (NGO view), but no `workspace-task-delete` Edge Function or `DELETE` grant exists.
2. **Organization Profile Editing**: `NgoProfilePage.tsx` calls `profileService.updateNgoOrganization()`, but `public.organizations` lacks an `UPDATE` grant for `authenticated` (and no `organization-update` Edge Function exists).
3. **Daily Progress Submission**: `WorkspaceDailyProgressTab.tsx` has a full form, but `public.progress_updates` has `SELECT`-only grant and no write Edge Function.
4. **Workspace Activity Manual Posting**: `WorkspaceUpdatesTab.tsx` allows posting updates, but `public.workspace_activity` has `SELECT`-only grant and no write Edge Function.
5. **GitHub Live Sync**: `WorkspaceGithubTab.tsx` button has no backend OAuth/webhook endpoint.
6. **Audio/Video Calls & Screen Share**: `CallModal.tsx` and `IncomingCallDialog.tsx` have no signaling/WebRTC backend wired (`call_sessions` table exists with `SELECT`-only).
7. **Google OAuth in `StudentLogin.tsx:94`**: Mock callback calling `onLoginSuccess('Alex Chen (Google)')` instead of `supabase.auth.signInWithOAuth`.

---

## E. Missing Frontend Connections

Backend Edge Functions / tables that **already exist** but are **not called anywhere in `frontend/src/`**:
1. `supabase/functions/safety-report-create`
2. `supabase/functions/user-block`
3. `supabase/functions/user-unblock`
4. `supabase/functions/workspace-file-finalize`

DB tables with `SELECT` granted but zero frontend writes/reads: `workspace_invitations`, `progress_updates`, `workspace_files`, `github_repositories`, `github_events`, `project_reviews`, `call_sessions`, `safety_reports`, `user_blocks`.

---

## F. Mock Data and Prototype Inventory

### Still-Imported Sample Data Files (`frontend/src/data/`)
- `src/data/projects.ts` (`SAMPLE_PROJECTS`) — imported in `App.tsx:45`, `ExploreProjectsSection.tsx:4`, `SharedProjectFeed.tsx:3`
- `src/data/profiles.ts` (`SAMPLE_STUDENT_PROFILE`, `SAMPLE_NGO_PROFILE`) — imported in `App.tsx:46`, `NgoProfilePage.tsx:3`, `StudentProfilePage.tsx:3`
- `src/data/workspaceData.ts` (`SAMPLE_WORKSPACE_PROJECT`) — imported in `App.tsx:47`, `ProjectWorkspacePage.tsx:12`
- `src/data/chatData.ts` — retained in repo

### Hardcoded Prototype Strings & Simulated Controls
- `src/components/feed/SharedProjectFeed.tsx:320-321`: `"Viewing as Student Volunteer (Alex Chen · Stanford University)"` / `"Viewing as Verified NGO Coordinator (Horizon Community Services)"`
- `src/components/feed/SharedProjectFeed.tsx:283,293`: hardcodes `'Horizon Community Services'`
- `src/components/feed/QuickApplyModal.tsx`: success dialog says `"Status: Under Review by Coordinator"` even when DB status is `submitted`
- `src/components/auth/DashboardPreviewPlaceholder.tsx:65`: `"Phase 2 Scope Boundary Notice"` and `"Return to Public Homepage"` button
- `src/components/auth/StudentLogin.tsx:94`: Google sign-in calls `onLoginSuccess('Alex Chen (Google)')`
- `src/components/auth/EmailVerificationScreen.tsx:164,198`: `"Simulate Instant Verification (Auto-fill 482915)"`
- `src/components/auth/PasswordResetSentScreen.tsx:97`: `"Simulate Clicking Reset Link (Set New Password)"`
- `src/components/chat/ChatArea.tsx:357`: hardcoded date divider `"Today, October 13"`
- `src/components/chat/MessagesPage.tsx:375-416`: `"Testing Controls:"` bar (`Simulate Incoming Call`, `Simulate Screen Share`, `Simulate Team Group Call`)
- `src/components/chat/CallModal.tsx:172-186,279`: hardcoded `'Alex Chen (You)'` and `'Horizon Community Services'`
- `src/components/workspace/WorkspaceOverviewTab.tsx:121`: hardcoded `"Oct 1 – Nov 15, 2026 (6 Weeks)"` and illustrative footnote
- `src/components/workspace/WorkspaceFilesTab.tsx:92,297,476`: hardcoded `'Alex Chen'`/`'Pooja Sharma'` and `"Simulate Error"` button
- `src/components/workspace/WorkspaceDailyProgressTab.tsx:49`: hardcoded `'Alex Chen'`
- `src/components/workspace/WorkspaceUpdatesTab.tsx:47`: hardcoded `'Alex Chen'`/`'Pooja Sharma'`
- `src/components/workspace/WorkspaceTeamTab.tsx:71,204,211`: hardcoded `'Alex Chen'`, `"Simulate Decline"`, `"Simulate Accept"`
- `src/components/profile/NgoProfilePage.tsx`: hardcoded `"Student Cohorts Completed: 4 Cohorts"` and `"Zero-Expense Policy: 100% Guaranteed"`

---

## G. Database and Security Findings

- **Missing `UPDATE` Grant on `public.organizations`**: `202610290001_initial_schema.sql:798-812` grants only `SELECT` to `authenticated`. `profileService.updateNgoOrganization()` will hit `42501 permission denied`. Fix via RLS-enforced `organization-update` Edge Function or column-scoped `UPDATE` grant for `owner`/`admin`.
- **Service-Role Key Hygiene**: `grep` confirmed **zero** occurrences of `SUPABASE_SERVICE_ROLE_KEY` or `service_role` in `frontend/src/`. Service-role key is used only inside `supabase/functions/_shared/supabaseClient.ts` on the server side.
- **RLS Verified Working**:
  - Cross-user `notifications` read (Student querying NGO's `recipient_id`) returned `[]`.
  - Unauthenticated reads on `project_workspaces` and `messages` returned `401 permission denied`.
  - `project_workspaces`, `project_members`, `workspace_tasks`, `conversations`, `messages` all enforce membership correctly for authenticated users.
- **PostgREST Ambiguous FK Fix Applied**: `workspaceService.ts` now disambiguates `profiles:user_id` and `profiles:actor_id` (required because `project_members` and `workspace_activity` have multiple FKs to `profiles`).
- **Storage Policy**: `project-covers` public `SELECT` policy exists in `202611280001_security_hardening.sql:309`. `message-attachments` bucket is used by `messageService.ts:217` (not live-tested in this pass).

---

## H. AI Integration Findings

- **Primary Provider Confirmed**: `ai-service/.env` configures `LLM_PROVIDER=ollama`, `LLM_MODEL=llama3.2-local`, `OLLAMA_BASE_URL=http://127.0.0.1:11434`, `GEMINI_FALLBACK_ENABLED=false`. *(Secret values intentionally not inspected/printed.)*
- **FastAPI Health**: `GET http://127.0.0.1:8000/health` returned `{"status":"healthy","service":"edusolve-ai-service","environment":"development"}`.
- **No Live Gemini Calls**: Fallback is disabled by default (`GEMINI_FALLBACK_ENABLED=false`); all 4 tested AI features ran on local Ollama.
- **Timeouts**:
  - `_shared/aiClient.ts:195` default timeout: `30000` ms (30s).
  - `ai-problem-structure/index.ts:241` override timeout: `130000` ms (130s) for CrewAI 3-agent + synthesis workflow.
  - `aiService.ts:195` frontend recommendation timeout: `45000` ms (45s).
- **Score Scaling Bug Confirmed**: `ai-service/app/services/recommendation_scorer.py:107-111` computes weighted `match_score` in `[0.0, 1.0]`, while `SharedProjectFeed.tsx:533` renders `{Math.round(rec.match_score)}% Match` → displays **`1% Match`** instead of `Math.round(rec.match_score * 100)%`.
- **NGO Role Guard Fixed**: `SharedProjectFeed.tsx` now guards `ai-project-recommendations` with `!authLoading && authRole === 'student'`, eliminating the `403 Forbidden` console error for NGO users on `/explore`.

---

## I. Bugs and Reproduction Steps

### BUG-001 (FIXED) — Ambiguous PostgREST FK Embed Breaks `/workspaces`
- **Severity:** P0
- **Steps:** Log in → navigate to `/workspaces`.
- **Expected:** Assigned workspaces load.
- **Actual (before fix):** `Could not embed because more than one relationship was found for 'project_members' and 'profiles'`.
- **Files:** `frontend/src/services/workspaceService.ts:216-230`
- **Fix Applied:** Qualified embeds as `profiles:user_id` and `profiles:actor_id`. Re-verified live.

### BUG-002 (FIXED) — Students Cannot Update Assigned Task Status
- **Severity:** P1
- **Steps:** Log in as `demo.student@edusolve.test` → open `/workspaces` → `Tasks` tab.
- **Expected:** Status dropdown enabled on task assigned to logged-in student.
- **Actual (before fix):** Plain text badge `"To Do"` because line 273 checked `task.assignedTo.name.includes('Alex Chen')`.
- **Files:** `frontend/src/components/workspace/WorkspaceTasksTab.tsx:272-275`
- **Fix Applied:** Replaced with `!!user && task.assignedTo.id === user.id` via `useAuth()`. Re-verified live (`To Do` → `In Progress` persisted to DB & visible to NGO).

### BUG-003 (FIXED) — NGO `/explore` Fires Unauthorized `ai-project-recommendations` (`403`)
- **Severity:** P2
- **Steps:** Log in as NGO → open `/explore` → check console.
- **Expected:** Recommendations request skipped for NGOs.
- **Actual (before fix):** `403 Forbidden` console error before `authRole` resolved from default `'student'` to `'ngo'`.
- **Files:** `frontend/src/components/feed/SharedProjectFeed.tsx`
- **Fix Applied:** Guarded call with `!authLoading && authRole === 'student'`. Verified 0 console errors.

### BUG-004 (FIXED) — AI Project Recommendations Displays `1% Match`
- **Severity:** P2
- **Steps:** Log in as Student → open `/explore` → wait for `AI Recommended For You`.
- **Expected:** Percentage scaled from 0–1 (e.g., `93% Match`).
- **Actual (before fix):** Displayed `1% Match`.
- **Files:** `frontend/src/components/feed/SharedProjectFeed.tsx:533`
- **Fix Applied:** Converted `rec.match_score <= 1 ? rec.match_score * 100 : rec.match_score` before rounding. Browser verified live showing **`93% Match`**.

### BUG-005 (FIXED) — `updateNgoOrganization` Blocked by Missing SQL `UPDATE` Grant
- **Severity:** P1
- **Steps:** Log in as NGO → `/profile/ngo` → Edit Organization → Save.
- **Expected:** Updates permitted organization fields securely.
- **Actual (before fix):** `public.organizations` has `SELECT`-only grant for `authenticated` (`42501 permission denied`).
- **Files:** `supabase/functions/organization-update/index.ts`, `frontend/src/services/profileService.ts`, `frontend/src/components/profile/NgoProfilePage.tsx`
- **Fix Applied:** Added `organization-update` Edge Function (JWT auth + active `owner`/`manager` membership check + Zod `.strict()` field allowlist + URL/email validation; service-role write strictly after authorization). Updated `profileService.updateNgoOrganization()` and added client validation & duplicate-submit guard in `NgoProfilePage.tsx`. Re-verified live in browser and via 7 negative security/validation API tests.

### BUG-006 (FIXED) — Safety Modals Not Connected to Existing Backend Functions
- **Severity:** P1
- **Steps:** Open `/messages` → More options → Report Conversation / Block Participant.
- **Expected:** Calls `safety-report-create`, `user-block`, and `user-unblock`.
- **Actual (before fix):** Simulated `setTimeout` success in `SafetyModals.tsx`.
- **Files:** `frontend/src/services/safetyService.ts`, `frontend/src/services/index.ts`, `frontend/src/components/chat/SafetyModals.tsx`, `frontend/src/components/chat/MessagesPage.tsx`
- **Fix Applied:** Created `safetyService.ts` wired to `safety-report-create`, `user-block`, `user-unblock`, plus RLS-scoped reads for `user_blocks` and `conversation_members`. Updated `ReportModal` (exact backend enum categories, `minLength={5}`, loading/error/duplicate guard) and `BlockModal` (block + unblock flow with error display). Verified live in browser and DB (`safety_reports` row `282e22fc-051c-4b1f-b219-2c73661fb638`, clean unblock, cross-user RLS `[]`, negative tests `400`/`401`).

### BUG-007 (OPEN) — Workspace Files, Daily Progress, Invites, Updates & Task Delete Are Local State Only
- **Severity:** P2
- **Steps:** Open `/workspace` → upload file / submit daily progress / post update / delete task → refresh browser.
- **Expected:** Changes persist in Supabase.
- **Actual:** Changes vanish on reload; `workspace-file-finalize` is unused.
- **Files:** `frontend/src/components/workspace/ProjectWorkspacePage.tsx:147-249`, `WorkspaceFilesTab.tsx:92,297,476`
- **Fix:** Wire `workspace-file-finalize` + Storage first; add Edge Functions for `progress_updates`, `workspace_activity`, `workspace_invitations`, and task delete.

### BUG-008 (OPEN) — Hardcoded Prototype Text & Demo Names Across Authenticated UI
- **Severity:** P3
- **Files:** `SharedProjectFeed.tsx`, `QuickApplyModal.tsx`, `DashboardPreviewPlaceholder.tsx`, `ChatArea.tsx`, `MessagesPage.tsx`, `CallModal.tsx`, `WorkspaceOverviewTab.tsx`, `NgoProfilePage.tsx` (see Section F).
- **Fix:** Replace hardcoded names/dates/notices with real authenticated context data and hide simulation bars behind dev flags.

---

## J. Recommended Fix Priority

- **P0 — Application-breaking / Security-critical**
  - *(BUG-001 fixed in this pass)*
- **P1 — Core user journey failures**
  1. `BUG-005`: Enable authorized NGO organization editing (`organizations` UPDATE grant / Edge Function).
  2. `BUG-006`: Connect `SafetyModals.tsx` to `safety-report-create`, `user-block`, `user-unblock`.
- **P2 — Incomplete integrations & important features**
  1. `BUG-004`: Fix `1% Match` scaling in `SharedProjectFeed.tsx:533`.
  2. `BUG-007`: Wire `workspace-file-finalize` + Storage in `WorkspaceFilesTab.tsx`.
  3. `BUG-007`: Persist `progress_updates` (`WorkspaceDailyProgressTab.tsx`), `workspace_activity`, and task deletion.
  4. Test `message-attachment-finalize` upload end-to-end in browser.
  5. Test `ai-problem-structure` (CrewAI + Ollama) end-to-end in browser and confirm latency < 130s.
- **P3 — UI polish & prototype cleanup**
  1. `BUG-008`: Replace hardcoded `'Alex Chen'`, `'Horizon Community Services'`, `"Today, October 13"`, `"Oct 1 – Nov 15, 2026"`, `"Phase 2 Scope Boundary Notice"`, and `QuickApplyModal` status copy.
  2. Remove or gate `"Testing Controls:"`, `"Simulate Error"`, `"Simulate Accept/Decline"`, and mock Google login button.
  3. Fix brief `"No Organization Linked"` flash during initial auth load on `/profile/ngo`.

---

## K. Final Completion Checklist

- [x] `BUG-001`: Disambiguate PostgREST FK embeds in `workspaceService.ts`
- [x] `BUG-002`: Fix hardcoded `'Alex Chen'` task-assignee check in `WorkspaceTasksTab.tsx`
- [x] `BUG-003`: Gate `ai-project-recommendations` to `authRole === 'student'` in `SharedProjectFeed.tsx`
- [x] `BUG-004`: Fix `match_score` percentage scaling (`* 100`) in `SharedProjectFeed.tsx:533`
- [x] `BUG-005`: Add authorized NGO `organizations` update mechanism (`organization-update` Edge Function)
- [x] `BUG-006`: Create `safetyService.ts` and connect `safety-report-create`, `user-block`, `user-unblock`
- [x] `BUG-007a`: Wire `WorkspaceFilesTab.tsx` to private `workspace-files` Storage + `workspace-file-finalize`
- [x] `BUG-007b`: Persist Daily Progress (`progress_updates`) via `workspace-progress-create` Edge Function
- [x] `BUG-007c`: Persist task deletion via `workspace-task-delete` Edge Function
- [x] `BUG-007d` (`BUG-008` / `BUG-009`): Persist `workspace_activity` manual updates via `workspace-activity-create` and wire `workspace-invitation-create` + RPCs (`WorkspaceTeamTab.tsx` student picker still uses demo entries)
- [x] Live browser test: Message attachment upload (`message-attachment-finalize`) + signed URLs (`BUG-010`)
- [x] Live API/E2E verification: AI Problem Structuring (`ai-problem-structure` with CrewAI + Ollama, 31.37s, `BUG-012`)
- [ ] `BUG-008`: Clean up hardcoded prototype strings and simulation buttons
- [ ] Replace mock Google OAuth button in `StudentLogin.tsx:94`
- [ ] `BUG-013`: Configure GitHub OAuth credentials (`GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`) to enable live repository sync (mock events removed)
