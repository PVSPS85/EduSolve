# EduSolve Row Level Security (RLS) & Database Security Guidelines

## 1. Core Principles

1. **Deny by Default**: Default table privileges are revoked from `anon` and `authenticated`. Every table has RLS enabled (`ALTER TABLE ... ENABLE ROW LEVEL SECURITY`).
2. **Postgres-Enforced Authorization**: Frontend visibility does not establish security boundaries. All data isolation is enforced at the database row level.
3. **No Direct Mutation of Critical Records**: Tables such as `organizations`, `projects`, `applications`, `project_workspaces`, `project_members`, `conversations`, and `messages` cannot be directly updated via PostgREST REST endpoints. State transitions are mediated by:
   - Scoped `SECURITY DEFINER` RPCs (`assign_project_to_student`, `submit_project_application`, `create_organization`, etc.)
   - Authenticated Supabase Edge Functions using validated caller JWTs or authorized service-role workflows.

---

## 2. Security Boundaries by Domain

### A. Organization Private Records
- `organization_private_records` stores official registration numbers (Darpan ID, Section 8, etc.) and registration document paths.
- RLS Policy `org_private_read_manager` restricts reads to:
  `private.can_manage_org(organization_id) OR private.is_platform_admin()`.
- Public/anonymous queries can **never** access this table.

### B. Student Profiles & Talent Records
- Students have exclusive `INSERT`, `UPDATE`, and `DELETE` control over their own:
  - `student_profiles` (`user_id = auth.uid()`)
  - `student_skills` (`student_id = auth.uid()`)
  - `student_portfolio_items` (`student_id = auth.uid()`)
  - `student_experiences` (`student_id = auth.uid()`)
  - `student_certifications` (`student_id = auth.uid()`)
- Read access is mediated by `private.can_view_student_profile(id)`:
  - Visible if profile has `visibility = 'members'` and no mutual block exists.
  - Visible if participants share an active workspace or active conversation.
  - Visible to NGO managers reviewing an active application.
  - Denied if a mutual entry exists in `user_blocks`.

### C. Projects & Public Feeds
- Anonymous users (`anon`) can only read projects whose organization is verified and posting-approved:
  `status IN ('published','in_progress','closed','completed') AND exists (verified organization with posting enabled)`.
- Organization representatives can read all projects belonging to their organization (including drafts and archived projects).

### D. Workspaces & Collaboration
- Only active members of a workspace (`project_members` with `status = 'active'`) can access:
  - `project_workspaces`
  - `project_members`
  - `workspace_tasks`
  - `progress_updates`
  - `workspace_files`
  - `workspace_activity`
  - `github_repositories` and `github_events`

### E. Storage Buckets & Policies
1. **`project-covers`** (Public):
   - Anonymous/authenticated read via `project_cover_read_public`.
   - Write/delete restricted to organization managers (`private.can_manage_org(safe_uuid_from_path(name, 1))`).
2. **`message-attachments`** (Private):
   - Path format: `<conversation_id>/<file_name>`
   - Read/write restricted to active conversation members (`private.is_conversation_member(safe_uuid_from_path(name, 1))`).
3. **`workspace-files`** (Private):
   - Path format: `<workspace_id>/<file_name>`
   - Read/write restricted to active workspace members (`private.is_workspace_member(safe_uuid_from_path(name, 1))`).
4. **`organization-documents`** (Private):
   - Path format: `<organization_id>/<file_name>`
   - Restricted to organization managers and platform admins.

---

## 3. Function Hardening & `search_path` Guidelines

All procedural functions (`private.*` helpers and `public.*` RPCs) are defined with:
```sql
SECURITY DEFINER
SET search_path = ''
```

### Rationale:
- `SET search_path = ''` protects against search path manipulation attacks (CVE-2018-1058), where a malicious actor creates objects in a schema that shadows system catalogs or application tables.
- All references inside functions MUST be fully schema-qualified (e.g., `public.projects`, `public.project_members`, `auth.uid()`, `private.can_manage_org`).
- Type casts must also be fully schema-qualified (e.g., `'accepted'::public.workspace_invitation_status`).

---

## 4. Transactional Team Capacity & Concurrency Control

EduSolve projects define a maximum team capacity via `projects.team_size_max`. Team size limits are enforced transactionally across all admission workflows:

1. **Direct Project Assignment (`assign_project_to_student`)**:
   - Acquires an exclusive row lock (`SELECT ... FOR UPDATE`) on the project row.
   - Evaluates active student members (`student_lead`, `student_collaborator`).
   - Rejects the assignment with error `22023` if the count has reached `team_size_max`.
2. **Team Invitation Approval (`review_workspace_invitation`)**:
   - Locks the invitation row (`workspace_invitations ... FOR UPDATE`).
   - Acquires an exclusive row lock (`SELECT ... FOR UPDATE`) on the parent `projects` row before admitting the student.
   - Evaluates active student headcount and enforces `team_size_max`.
   - Rejects the approval with error `22023` if the workspace has reached capacity.
3. **Deadlock Prevention & Serialization**:
   - Both workflows lock the same parent `projects` row before modifying `project_members`, establishing strict serializability. Concurrent requests serialize at the project row lock, ensuring simultaneous assignments or invitation reviews cannot exceed the configured team capacity.
