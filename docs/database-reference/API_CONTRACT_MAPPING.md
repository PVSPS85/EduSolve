# EduSolve API Contract & Type Mapping Reference

This document bridges the frontend TypeScript models (`origin/frontend`), AI service schemas (`origin/agents`), and PostgreSQL relational tables.

---

## 1. Frontend vs Database Enumeration Mappings

| Domain Concept | Frontend Model (`frontend/src/types.ts`) | PostgreSQL Database Enum | Notes & Conversion Guidance |
|---|---|---|---|
| **Work Mode** | `'Remote' \| 'Hybrid' \| 'In-Person'` | `public.work_mode`: `'remote'`, `'hybrid'`, `'onsite'` | Map `'In-Person'` <-> `'onsite'`. Lowercase string conversion required. |
| **Task Status** | `'todo' \| 'in-progress' \| 'completed' \| 'blocked'` | `public.task_status`: `'todo'`, `'in_progress'`, `'completed'`, `'blocked'` | Map kebab-case `'in-progress'` <-> snake_case `'in_progress'`. |
| **Application Status** | `'Under Review' \| 'Accepted' \| 'Interview Scheduled'` | `public.application_status`: `'submitted'`, `'under_review'`, `'accepted'`, `'declined'`, `'withdrawn'` | Frontend uses title-spaced labels for display. Map `'Under Review'` <-> `'under_review'`. |
| **Invitation Status** | `'Pending' \| 'Accepted' \| 'Declined' \| 'Approval Pending' \| 'Approved' \| 'Rejected'` | `public.workspace_invitation_status`: `'pending'`, `'accepted'`, `'declined'`, `'approved'`, `'rejected'`, `'cancelled'` | Database enforces two-stage workflow: Student accepts (`'accepted'`), then NGO approves (`'approved'`). |
| **Workspace Role** | `'NGO Lead' \| 'Student Lead' \| 'Student Collaborator'` | `public.workspace_member_role`: `'ngo_representative'`, `'student_lead'`, `'student_collaborator'` | Internal keys are snake_case. |
| **Verification Status**| `'verified' \| 'pending' \| 'additional-info' \| 'rejected'` | `public.organization_verification_status`: `'not_submitted'`, `'pending_review'`, `'checking_records'`, `'additional_information_required'`, `'under_manual_review'`, `'verified'`, `'rejected'` | Database maintains granular sub-states during external verification checks. |

---

## 2. AI Service Compatibility (`origin/agents`)

### Skill Evidence Tiers (`student_skills`)
Added in migration `202611280001_security_hardening.sql`:

```sql
public.skill_evidence_level:
  - 'self_reported'  -- Unverified claim in profile skills list
  - 'portfolio_item' -- Demonstrated in student portfolio project
  - 'experience'     -- Attested in previous work or volunteer experience
  - 'certification'  -- Credential validated by external authority
```

### Recommendation Candidate Project Payload
The Edge Function constructs recommendation candidates by querying `public.projects`:
- `id` -> `projects.id`
- `title` -> `projects.title`
- `category` -> `projects.category`
- `short_description` -> `projects.short_description`
- `required_skills` -> `projects.required_skills` (array of text)
- `weekly_commitment_hours` -> `projects.weekly_commitment_hours`
- `work_mode` -> `projects.work_mode`
- `duration_weeks` -> `projects.duration_weeks`
- `constraints` -> `projects.constraints`

---

## 3. Transactional RPC Call Signatures

| RPC Name | Frontend Invocation | Parameters | Expected Output |
|---|---|---|---|
| `submit_project_application` | `supabase.rpc('submit_project_application', {...})` | `p_project_id`, `p_intro_message`, `p_relevant_skills`, `p_portfolio_url` | `{ application_id, conversation_id, application_status }` |
| `assign_project_to_student` | `supabase.rpc('assign_project_to_student', {...})` | `p_project_id`, `p_student_id`, `p_assignment_note` | `{ workspace_id, application_id, member_role }` |
| `create_organization` | `supabase.rpc('create_organization', {...})` | `p_display_name`, `p_legal_name`, `p_registration_type`, `p_registration_identifier`, `p_official_email`, ... | `{ organization_id, verification_status }` |
| `invite_workspace_student` | `supabase.rpc('invite_workspace_student', {...})` | `p_workspace_id`, `p_invitee_id`, `p_invitation_message` | `{ invitation_id, invitation_status }` |
| `respond_workspace_invitation`| `supabase.rpc('respond_workspace_invitation', {...})` | `p_invitation_id`, `p_accept` (bool) | `workspace_invitation_status` |
| `review_workspace_invitation` | `supabase.rpc('review_workspace_invitation', {...})` | `p_invitation_id`, `p_approve` (bool) | `{ invitation_id, invitation_status }` |
| `submit_progress_update` | `supabase.rpc('submit_progress_update', {...})` | `p_workspace_id`, `p_report_date`, `p_completed_work`, `p_next_steps`, `p_blockers`, ... | `{ progress_update_id, report_date }` |
| `complete_project` | `supabase.rpc('complete_project', {...})` | `p_workspace_id` | `{ project_id, project_status, workspace_status }` |
| `submit_project_review` | `supabase.rpc('submit_project_review', {...})` | `p_workspace_id`, `p_student_id`, `p_overall_rating`, ... | `review_id (UUID)` |
