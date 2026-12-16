# EduSolve Database Entity Dictionary

This document details all 35 tables, their column definitions, keys, and operational constraints.

---

### 1. `public.profiles`
- **Purpose**: Core identity row linked 1:1 to `auth.users`. Contains public/shared display information.
- **Primary Key**: `id (UUID)` referencing `auth.users(id) ON DELETE CASCADE`.
- **Columns**:
  - `display_name text NOT NULL`: Display name (1–100 characters).
  - `avatar_path text`: Relative path in storage.
  - `bio text`: Biography (max 1200 characters).
  - `visibility public.profile_visibility NOT NULL DEFAULT 'members'`: Enum (`'members'`, `'applications_only'`, `'private'`).
  - `created_at`, `updated_at`: Timestamps.

### 2. `public.user_blocks`
- **Purpose**: Mutual communication and interaction blocks between users.
- **Primary Key**: `id (UUID)`.
- **Foreign Keys**: `blocker_id -> profiles(id)`, `blocked_user_id -> profiles(id)`.
- **Constraints**: `UNIQUE(blocker_id, blocked_user_id)`, `CHECK (blocker_id <> blocked_user_id)`.

### 3. `public.student_profiles`
- **Purpose**: Student-specific academic, location, and availability attributes.
- **Primary Key**: `user_id (UUID)` referencing `profiles(id) ON DELETE CASCADE`.
- **Columns**: `institution_name`, `degree`, `study_year` (1–12), `preferred_work_mode` (`'remote'`, `'onsite'`, `'hybrid'`), `availability` (`'available'`, `'limited'`, `'unavailable'`), `availability_hours_per_week` (0–80), `city`, `country`, `portfolio_url`, `github_url`.

### 4. `public.student_skills`
- **Purpose**: Granular student competencies categorized by proficiency and verified evidence tiers.
- **Primary Key**: `id (UUID)`.
- **Foreign Keys**: `student_id -> student_profiles(user_id) ON DELETE CASCADE`.
- **Columns**:
  - `skill_name text NOT NULL` (1–80 chars).
  - `proficiency text` (`'beginner'`, `'intermediate'`, `'advanced'`, `'expert'`).
  - `evidence_level public.skill_evidence_level NOT NULL DEFAULT 'self_reported'` (`'self_reported'`, `'portfolio_item'`, `'experience'`, `'certification'`).
- **Constraints**: `UNIQUE(student_id, skill_name)`.

### 5. `public.student_portfolio_items`
- **Purpose**: Student demonstration projects, live links, and repository URLs.
- **Primary Key**: `id (UUID)`.
- **Foreign Keys**: `student_id -> student_profiles(user_id) ON DELETE CASCADE`.
- **Columns**: `title`, `description`, `url`, `technologies text[]`, `sort_order`.

### 6. `public.student_experiences`
- **Purpose**: Documented volunteer, employment, or academic project experience.
- **Primary Key**: `id (UUID)`.
- **Foreign Keys**: `student_id -> student_profiles(user_id) ON DELETE CASCADE`.
- **Columns**: `organization_or_project`, `role_title`, `description`, `start_date`, `end_date`, `is_current`.
- **Constraints**: `CHECK (end_date IS NULL OR start_date IS NULL OR end_date >= start_date)`.

### 7. `public.student_certifications`
- **Purpose**: External certificates and credential verification links.
- **Primary Key**: `id (UUID)`.
- **Foreign Keys**: `student_id -> student_profiles(user_id) ON DELETE CASCADE`.
- **Columns**: `title`, `issuer`, `issue_date`, `credential_url`.

### 8. `public.organizations`
- **Purpose**: Public profile of NGOs, trusts, societies, and community organizations.
- **Primary Key**: `id (UUID)`.
- **Foreign Keys**: `created_by -> profiles(id) ON DELETE RESTRICT`.
- **Columns**: `display_name`, `slug UNIQUE`, `description`, `mission`, `focus_areas text[]`, `city`, `region`, `country`, `website_url`, `public_contact_email`, `logo_path`, `cover_image_path`, `verification_status`, `project_posting_enabled boolean`.

### 9. `public.organization_private_records`
- **Purpose**: Sensitive legal and official registration records (Darpan ID, Section 8, Trust Deed).
- **Primary Key**: `organization_id (UUID)` referencing `organizations(id) ON DELETE CASCADE`.
- **Columns**: `legal_name`, `registration_type`, `registration_identifier`, `official_email`, `registered_state`, `supporting_document_paths text[]`, `submitted_at`.
- **Constraints**: `UNIQUE(registration_type, registration_identifier)`.

### 10. `public.organization_members`
- **Purpose**: Organization staff and representative role assignments.
- **Primary Key**: `id (UUID)`.
- **Foreign Keys**: `organization_id -> organizations(id)`, `user_id -> profiles(id)`.
- **Columns**: `role` (`'owner'`, `'manager'`, `'representative'`, `'member'`), `status` (`'invited'`, `'active'`, `'suspended'`, `'removed'`).
- **Constraints**: `UNIQUE(organization_id, user_id)`.

### 11. `public.platform_admins`
- **Purpose**: Platform-level administrative authorization table.
- **Primary Key**: `user_id (UUID)` referencing `profiles(id) ON DELETE CASCADE`.

### 12. `public.organization_verification_checks`
- **Purpose**: Audit trail of automated registry checks and human verification decisions.
- **Primary Key**: `id (UUID)`.
- **Foreign Keys**: `organization_id -> organizations(id)`, `checked_by -> profiles(id)`.
- **Columns**: `source_name`, `result`, `evidence jsonb`, `private_notes`.

### 13. `public.projects`
- **Purpose**: Community problems, deliverables, constraints, and project expectations submitted by NGOs.
- **Primary Key**: `id (UUID)`.
- **Foreign Keys**: `organization_id -> organizations(id)`, `created_by -> profiles(id)`.
- **Columns**: `title`, `category`, `short_description`, `problem_statement`, `why_it_matters`, `objectives text[]`, `required_skills text[]`, `expected_deliverables text[]`, `duration_weeks`, `work_mode`, `weekly_commitment_hours`, `team_size_min`, `team_size_max`, `constraints`, `material_expenses`, `cover_image_path`, `status`, `published_at`, `closed_at`.
- **Constraints**: `CHECK (team_size_min IS NULL OR team_size_max IS NULL OR team_size_max >= team_size_min)`.

### 14. `public.applications`
- **Purpose**: Student applications submitted to published projects.
- **Primary Key**: `id (UUID)`.
- **Foreign Keys**: `project_id -> projects(id)`, `student_id -> student_profiles(user_id)`.
- **Columns**: `intro_message`, `relevant_skills text[]`, `portfolio_url`, `status` (`'submitted'`, `'under_review'`, `'accepted'`, `'declined'`, `'withdrawn'`).
- **Constraints**: `UNIQUE(project_id, student_id)`.

### 15. `public.student_saved_projects`
- **Purpose**: Student bookmarks for project opportunities.
- **Primary Key**: `(student_id, project_id)`.

### 16. `public.project_dismissals`
- **Purpose**: Student feed exclusions (hidden opportunities).
- **Primary Key**: `(student_id, project_id)`.

### 17. `public.conversations`
- **Purpose**: Messaging threads (direct student-NGO chats or project group workspaces).
- **Primary Key**: `id (UUID)`.
- **Columns**: `type` (`'direct'`, `'project_group'`), `project_id`, `organization_id`, `student_id`.
- **Constraints**: Partial unique indexes on `(project_id, organization_id, student_id)` for direct chats, and `(project_id, organization_id)` for group chats.

### 18. `public.conversation_members`
- **Purpose**: Membership roster and unread indicators for chat threads.
- **Primary Key**: `id (UUID)`.
- **Constraints**: `UNIQUE(conversation_id, user_id)`.

### 19. `public.messages`
- **Purpose**: Individual chat messages.
- **Primary Key**: `id (UUID)`.
- **Columns**: `conversation_id`, `sender_id`, `message_type`, `body`, `reply_to_id`, `client_message_id`.
- **Constraints**: Partial unique index on `(sender_id, client_message_id)` for idempotent message delivery.

### 20. `public.message_attachments`
- **Purpose**: Metadata for files and images attached to messages.
- **Primary Key**: `id (UUID)`.
- **Columns**: `message_id`, `storage_path UNIQUE`, `original_file_name`, `mime_type`, `size_bytes` (<= 20 MB).

### 21. `public.project_workspaces`
- **Purpose**: Private workspace for an assigned project. Strictly 1 workspace per project.
- **Primary Key**: `id (UUID)`.
- **Foreign Keys**: `project_id -> projects(id) UNIQUE`, `organization_id -> organizations(id)`.
- **Columns**: `status` (`'active'`, `'completed'`, `'archived'`).

### 22. `public.project_members`
- **Purpose**: Workspace roster mapping students and NGO representatives to roles.
- **Primary Key**: `id (UUID)`.
- **Columns**: `workspace_id`, `user_id`, `role` (`'ngo_representative'`, `'student_lead'`, `'student_collaborator'`), `status`.
- **Constraints**: `UNIQUE(workspace_id, user_id)`.

### 23. `public.workspace_invitations`
- **Purpose**: Two-phase team expansion invitations (student accept -> NGO approve).
- **Primary Key**: `id (UUID)`.
- **Columns**: `workspace_id`, `invited_by`, `invitee_id`, `status` (`'pending'`, `'accepted'`, `'declined'`, `'approved'`, `'rejected'`, `'cancelled'`).

### 24. `public.workspace_tasks`
- **Purpose**: Workspace task management (to-do, in progress, completed, blocked).
- **Primary Key**: `id (UUID)`.
- **Columns**: `workspace_id`, `title`, `description`, `assignee_id`, `deadline`, `status`, `completion_note`.

### 25. `public.progress_updates`
- **Purpose**: Daily student progress logs.
- **Primary Key**: `id (UUID)`.
- **Constraints**: `UNIQUE(workspace_id, author_id, report_date)` (one report per member per day).

### 26. `public.workspace_files`
- **Purpose**: Deliverables, documents, and assets shared in workspaces.
- **Primary Key**: `id (UUID)`.
- **Columns**: `workspace_id`, `uploaded_by`, `related_task_id`, `storage_path UNIQUE`, `size_bytes` (<= 50 MB).

### 27. `public.workspace_activity`
- **Purpose**: Append-only audit ledger of workspace events.
- **Primary Key**: `id (UUID)`.

### 28. `public.github_repositories`
- **Purpose**: Linked GitHub repository metadata (OAuth tokens stored in server-side vault).
- **Primary Key**: `id (UUID)`.
- **Constraints**: `workspace_id UNIQUE`, `repository_node_id UNIQUE`.

### 29. `public.github_events`
- **Purpose**: Webhook delivery events for repository commits and PRs.
- **Primary Key**: `id (UUID)`.
- **Constraints**: `provider_delivery_id UNIQUE`.

### 30. `public.project_reviews`
- **Purpose**: Multidimensional post-project evaluations issued by NGOs to completed students.
- **Primary Key**: `id (UUID)`.
- **Columns**: `overall_rating` (1–5), `quality_rating`, `reliability_rating`, `communication_rating`, `teamwork_rating`, `written_review`.
- **Constraints**: `UNIQUE(workspace_id, reviewer_organization_id, reviewee_student_id)`.

### 31. `public.notifications`
- **Purpose**: User-specific in-app notification alerts.
- **Primary Key**: `id (UUID)`.
- **Foreign Keys**: `recipient_id -> profiles(id) ON DELETE CASCADE`.

### 32. `public.safety_reports`
- **Purpose**: User reporting and moderation tickets.
- **Primary Key**: `id (UUID)`.

### 33. `public.call_sessions`
- **Purpose**: WebRTC / audio-video session room tokens and duration records.
- **Primary Key**: `id (UUID)`.

### 34. `public.ai_usage_events`
- **Purpose**: Server-side telemetry on token usage and latency.
- **Primary Key**: `id (UUID)`.

### 35. `public.email_delivery_logs`
- **Purpose**: Resend email delivery tracking.
- **Primary Key**: `id (UUID)`.
