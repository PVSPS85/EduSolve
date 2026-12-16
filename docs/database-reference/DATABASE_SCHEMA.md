# EduSolve Database Architecture & Schema Specification

## 1. Architectural Overview

EduSolve connects community organizations (NGOs) facing real-world educational and community challenges with student volunteers.
The persistence tier is built on **PostgreSQL (Supabase)**, utilizing **Row Level Security (RLS)**, transactional stored procedures (RPCs), Supabase Auth, and Supabase Storage.

### Design Principles:
1. **Volunteering Platform, Not Freelancing**: No bidding, escrow, or hourly billing. Focus on clear scope, weekly commitment hours, deliverables, and learning outcomes.
2. **Explicit Security Boundaries**: Client applications access data through authenticated sessions constrained by RLS. Multi-step state transitions execute in atomic `SECURITY DEFINER` procedures or server-side Edge Functions.
3. **Privacy by Design**: Sensitive NGO registration records (`organization_private_records`) are physically isolated from public directory profiles (`organizations`).
4. **Single-Workspace Invariant**: Every project has at most one shared workspace (`UNIQUE(project_id)` on `project_workspaces`), provisioned atomically upon student assignment.
5. **AI Safety Boundaries**: AI assistance is advisory. The database stores telemetry metadata in `ai_usage_events`, but never unverified claims or private user secrets.

---

## 2. Entity Groups & Domain Structure

The database consists of 35 tables across 10 functional domains:

1. **Authentication & Identity**: `profiles`, `user_blocks`, `platform_admins`
2. **Student Talent & Experience**: `student_profiles`, `student_skills`, `student_portfolio_items`, `student_experiences`, `student_certifications`
3. **NGOs & Verification**: `organizations`, `organization_private_records`, `organization_members`, `organization_verification_checks`
4. **Projects & Opportunities**: `projects`, `student_saved_projects`, `project_dismissals`
5. **Applications**: `applications`
6. **Communication & Messaging**: `conversations`, `conversation_members`, `messages`, `message_attachments`, `call_sessions`
7. **Workspaces & Collaboration**: `project_workspaces`, `project_members`, `workspace_invitations`, `workspace_tasks`, `progress_updates`, `workspace_files`, `workspace_activity`
8. **External Integrations**: `github_repositories`, `github_events`
9. **Feedback & Quality**: `project_reviews`, `student_rating_summary` (view)
10. **Platform Operations & Safety**: `notifications`, `safety_reports`, `ai_usage_events`, `email_delivery_logs`

---

## 3. Entity-Relationship Diagram

```mermaid
erDiagram
    PROFILES ||--o| STUDENT_PROFILES : "extends (1:1)"
    PROFILES ||--o{ ORGANIZATIONS : "creates"
    PROFILES ||--o{ ORGANIZATION_MEMBERS : "belongs to"
    PROFILES ||--o{ USER_BLOCKS : "blocks / blocked"
    PROFILES ||--o{ NOTIFICATIONS : "receives"
    PROFILES ||--o{ SAFETY_REPORTS : "submits"

    STUDENT_PROFILES ||--o{ STUDENT_SKILLS : "has"
    STUDENT_PROFILES ||--o{ STUDENT_PORTFOLIO_ITEMS : "showcases"
    STUDENT_PROFILES ||--o{ STUDENT_EXPERIENCES : "documents"
    STUDENT_PROFILES ||--o{ STUDENT_CERTIFICATIONS : "attains"
    STUDENT_PROFILES ||--o{ APPLICATIONS : "submits"
    STUDENT_PROFILES ||--o{ STUDENT_SAVED_PROJECTS : "bookmarks"
    STUDENT_PROFILES ||--o{ PROJECT_DISMISSALS : "dismisses"
    STUDENT_PROFILES ||--o{ PROJECT_REVIEWS : "reviewed in"

    ORGANIZATIONS ||--o| ORGANIZATION_PRIVATE_RECORDS : "isolates (1:1)"
    ORGANIZATIONS ||--o{ ORGANIZATION_MEMBERS : "employs"
    ORGANIZATIONS ||--o{ ORGANIZATION_VERIFICATION_CHECKS : "audited by"
    ORGANIZATIONS ||--o{ PROJECTS : "posts"

    PROJECTS ||--o{ APPLICATIONS : "receives"
    PROJECTS ||--o| PROJECT_WORKSPACES : "spawns on assignment (1:1)"
    PROJECTS ||--o{ CONVERSATIONS : "associated with"

    APPLICATIONS ||--o| CONVERSATIONS : "spawns direct chat (1:1)"

    CONVERSATIONS ||--o{ CONVERSATION_MEMBERS : "includes"
    CONVERSATIONS ||--o{ MESSAGES : "contains"
    CONVERSATIONS ||--o{ CALL_SESSIONS : "hosts"
    MESSAGES ||--o{ MESSAGE_ATTACHMENTS : "attaches"

    PROJECT_WORKSPACES ||--o{ PROJECT_MEMBERS : "consists of"
    PROJECT_WORKSPACES ||--o{ WORKSPACE_INVITATIONS : "issues"
    PROJECT_WORKSPACES ||--o{ WORKSPACE_TASKS : "tracks"
    PROJECT_WORKSPACES ||--o{ PROGRESS_UPDATES : "logs"
    PROJECT_WORKSPACES ||--o{ WORKSPACE_FILES : "stores"
    PROJECT_WORKSPACES ||--o{ WORKSPACE_ACTIVITY : "records"
    PROJECT_WORKSPACES ||--o{ GITHUB_REPOSITORIES : "links"
    PROJECT_WORKSPACES ||--o{ PROJECT_REVIEWS : "evaluated upon completion"

    GITHUB_REPOSITORIES ||--o{ GITHUB_EVENTS : "ingests"
```

---

## 4. Migration Execution Order

Migrations are sequential, versioned SQL files applied in timestamp order:

1. **`202610290001_initial_schema.sql`**:
   - Initial foundational schema (35 tables, 23 enums, RLS policies, 8 baseline RPCs, storage buckets).
2. **`202611280001_security_hardening.sql`**:
   - AI skill evidence enum (`skill_evidence_level`) and table alterations.
   - Profile visibility enhancement in shared conversation/workspace contexts.
   - Project team-size capacity validation in `assign_project_to_student`.
   - Public SELECT policy for `project-covers` storage bucket.
3. **`202611280002_invitation_capacity_enforcement.sql`**:
   - Project team-size capacity validation in `review_workspace_invitation`.
   - Serializes invitation approval against project assignment via project row locking.
