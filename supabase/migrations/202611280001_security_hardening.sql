-- EduSolve Security Hardening & Compatibility Migration
-- Migration: 202611280001_security_hardening.sql
-- Applies after: 202610290001_initial_schema.sql
-- Purpose: 
--   1. Add public.skill_evidence_level enum and evidence_level column to student_skills for AI recommendation compatibility.
--   2. Enhance profile visibility in shared contexts (conversations and workspaces) while respecting blocking rules.
--   3. Enforce transactional project team size limits in assign_project_to_student.
--   4. Handle idempotent assignment and prevent duplicate notifications via v_student_already_active.
--   5. Provide explicit public SELECT policy for the project-covers storage bucket.

-- ============================================================================
-- 1. AI SKILL EVIDENCE COMPATIBILITY
-- ============================================================================

do $$
begin
  if not exists (select 1 from pg_type t join pg_namespace n on n.oid = t.typnamespace where n.nspname = 'public' and t.typname = 'skill_evidence_level') then
    create type public.skill_evidence_level as enum (
      'self_reported',
      'portfolio_item',
      'experience',
      'certification'
    );
  end if;
end;
$$;

alter table public.student_skills
  add column if not exists evidence_level public.skill_evidence_level not null default 'self_reported';

create index if not exists student_skills_student_evidence_idx
  on public.student_skills(student_id, evidence_level);

-- ============================================================================
-- 2. PROFILE VISIBILITY IN SHARED CONTEXTS
-- ============================================================================

-- Replace private.can_view_student_profile with an updated, security-definer helper
-- that allows members of shared conversations and workspaces to view basic profile info.
-- Respects user blocking and avoids RLS recursion.
create or replace function private.can_view_student_profile(p_student_id uuid, p_viewer_id uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    -- 1. Self or Platform Admin always permitted
    (p_student_id = p_viewer_id or private.is_platform_admin(p_viewer_id))
    or (
      -- 2. Mutual blocks always deny access to profile
      not private.is_blocked_pair(p_student_id, p_viewer_id)
      and (
        -- 3. Public to authenticated members if visibility is 'members'
        exists (
          select 1 from public.profiles p
          where p.id = p_student_id and p.visibility = 'members'::public.profile_visibility
        )
        -- 4. Shared active conversation (direct or group chat participants)
        or exists (
          select 1
          from public.conversation_members cm_viewer
          join public.conversation_members cm_target on cm_target.conversation_id = cm_viewer.conversation_id
          where cm_viewer.user_id = p_viewer_id and cm_viewer.status = 'active'::public.conversation_member_status
            and cm_target.user_id = p_student_id and cm_target.status = 'active'::public.conversation_member_status
        )
        -- 5. Shared active workspace (teammates and NGO representatives)
        or exists (
          select 1
          from public.project_members pm_viewer
          join public.project_members pm_target on pm_target.workspace_id = pm_viewer.workspace_id
          where pm_viewer.user_id = p_viewer_id and pm_viewer.status = 'active'::public.workspace_member_status
            and pm_target.user_id = p_student_id and pm_target.status = 'active'::public.workspace_member_status
        )
        -- 6. Active application context (NGO representative reviewing student applicant)
        or exists (
          select 1
          from public.applications a
          join public.projects pr on pr.id = a.project_id
          join public.organization_members om on om.organization_id = pr.organization_id
          where a.student_id = p_student_id
            and om.user_id = p_viewer_id and om.status = 'active'::public.organization_member_status
            and om.role in ('owner'::public.organization_member_role, 'manager'::public.organization_member_role, 'representative'::public.organization_member_role)
            and a.status in ('submitted'::public.application_status, 'under_review'::public.application_status, 'accepted'::public.application_status)
        )
        -- 7. Active application context (Student applicant viewing NGO representative)
        or exists (
          select 1
          from public.applications a
          join public.projects pr on pr.id = a.project_id
          join public.organization_members om on om.organization_id = pr.organization_id
          where a.student_id = p_viewer_id
            and om.user_id = p_student_id and om.status = 'active'::public.organization_member_status
            and om.role in ('owner'::public.organization_member_role, 'manager'::public.organization_member_role, 'representative'::public.organization_member_role)
            and a.status in ('submitted'::public.application_status, 'under_review'::public.application_status, 'accepted'::public.application_status)
        )
      )
    );
$$;

-- ============================================================================
-- 3. TRANSACTIONAL TEAM-SIZE ENFORCEMENT & IDEMPOTENCY IN ASSIGNMENT RPC
-- ============================================================================

create or replace function public.assign_project_to_student(
  p_project_id uuid,
  p_student_id uuid,
  p_assignment_note text default null
)
returns table (workspace_id uuid, application_id uuid, member_role public.workspace_member_role)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_project public.projects%rowtype;
  v_application_id uuid;
  v_application_status public.application_status;
  v_workspace_id uuid;
  v_group_conversation_id uuid;
  v_member_role public.workspace_member_role;
  v_student_already_active boolean := false;
  v_active_student_count integer;
begin
  if v_actor is null then
    raise exception using errcode = '28000', message = 'Authentication required';
  end if;

  -- Lock the project row to prevent race conditions during concurrent assignments
  select p.* into v_project from public.projects p where p.id = p_project_id for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Project not found';
  end if;

  if not private.can_manage_org(v_project.organization_id, v_actor) then
    raise exception using errcode = '42501', message = 'Only an authorized organization representative can assign this project';
  end if;

  if not exists (
    select 1 from public.organizations o
    where o.id = v_project.organization_id
      and o.verification_status = 'verified'::public.organization_verification_status
      and o.project_posting_enabled = true
  ) then
    raise exception using errcode = '42501', message = 'Organization is not approved to assign projects';
  end if;

  if not exists (select 1 from public.student_profiles s where s.user_id = p_student_id) then
    raise exception using errcode = '22023', message = 'Target user is not an eligible student';
  end if;

  if private.is_blocked_pair(v_actor, p_student_id) or private.is_blocked_pair(v_project.created_by, p_student_id) then
    raise exception using errcode = '42501', message = 'Project assignment is not allowed because a participant has blocked the other';
  end if;

  -- Lock student application
  select a.id, a.status into v_application_id, v_application_status
  from public.applications a
  where a.project_id = p_project_id and a.student_id = p_student_id for update;

  if not found or v_application_status not in ('submitted'::public.application_status, 'under_review'::public.application_status, 'accepted'::public.application_status) then
    raise exception using errcode = '22023', message = 'Student must have an eligible application for this project';
  end if;

  if v_project.status not in ('published'::public.project_status, 'in_progress'::public.project_status) then
    raise exception using errcode = '22023', message = 'Project is not open for assignment';
  end if;

  -- Create or retrieve the unique project workspace (1:1 invariant)
  insert into public.project_workspaces(project_id, organization_id, created_by, status)
  values (p_project_id, v_project.organization_id, v_actor, 'active'::public.workspace_status)
  on conflict (project_id) do update set updated_at = now()
  returning id into v_workspace_id;

  -- Check if the student is already an active member of this workspace
  select exists (
    select 1 from public.project_members pm
    where pm.workspace_id = v_workspace_id
      and pm.user_id = p_student_id
      and pm.status = 'active'::public.workspace_member_status
  ) into v_student_already_active;

  -- Enforce project team capacity limits if adding a new student
  if not v_student_already_active and v_project.team_size_max is not null then
    select count(*)::integer into v_active_student_count
    from public.project_members pm
    where pm.workspace_id = v_workspace_id
      and pm.status = 'active'::public.workspace_member_status
      and pm.role in ('student_lead'::public.workspace_member_role, 'student_collaborator'::public.workspace_member_role);

    if v_active_student_count >= v_project.team_size_max then
      raise exception using errcode = '22023', message = 'Project workspace has reached maximum team capacity';
    end if;
  end if;

  -- Ensure assigning NGO representative is an active workspace member
  insert into public.project_members(workspace_id, user_id, role, status, added_by)
  values (v_workspace_id, v_actor, 'ngo_representative'::public.workspace_member_role, 'active'::public.workspace_member_status, v_actor)
  on conflict (workspace_id, user_id) do update set status = 'active'::public.workspace_member_status;

  -- Ensure project group conversation exists
  insert into public.conversations(type, project_id, organization_id, student_id, created_by)
  values ('project_group'::public.conversation_type, p_project_id, v_project.organization_id, null, v_actor)
  on conflict (project_id, organization_id) where type = 'project_group'::public.conversation_type
  do update set updated_at = now()
  returning id into v_group_conversation_id;

  insert into public.conversation_members(conversation_id, user_id, status)
  values (v_group_conversation_id, v_actor, 'active'::public.conversation_member_status)
  on conflict (conversation_id, user_id) do update set status = 'active'::public.conversation_member_status;

  -- Determine appropriate student role (first active student is lead, subsequent are collaborators)
  if exists (
    select 1 from public.project_members pm
    where pm.workspace_id = v_workspace_id
      and pm.role = 'student_lead'::public.workspace_member_role
      and pm.status = 'active'::public.workspace_member_status
      and pm.user_id <> p_student_id
  ) then
    v_member_role := 'student_collaborator'::public.workspace_member_role;
  else
    v_member_role := 'student_lead'::public.workspace_member_role;
  end if;

  -- Upsert student workspace membership
  insert into public.project_members(workspace_id, user_id, role, status, added_by)
  values (v_workspace_id, p_student_id, v_member_role, 'active'::public.workspace_member_status, v_actor)
  on conflict (workspace_id, user_id) do update
    set status = 'active'::public.workspace_member_status,
        role = case when project_members.role = 'student_lead'::public.workspace_member_role then project_members.role else excluded.role end;

  -- Add student to group conversation
  insert into public.conversation_members(conversation_id, user_id, status)
  values (v_group_conversation_id, p_student_id, 'active'::public.conversation_member_status)
  on conflict (conversation_id, user_id) do update set status = 'active'::public.conversation_member_status;

  -- Ensure direct conversation access between actor and student
  insert into public.conversation_members(conversation_id, user_id, status)
  select c.id, v_actor, 'active'::public.conversation_member_status
  from public.conversations c
  where c.type = 'direct'::public.conversation_type
    and c.project_id = p_project_id
    and c.organization_id = v_project.organization_id
    and c.student_id = p_student_id
  on conflict (conversation_id, user_id) do update set status = 'active'::public.conversation_member_status;

  -- Update application status
  update public.applications a
  set status = 'accepted'::public.application_status,
      reviewed_by = v_actor,
      reviewed_at = coalesce(a.reviewed_at, now()),
      accepted_at = coalesce(a.accepted_at, now())
  where a.id = v_application_id;

  -- Update project status to in_progress
  update public.projects p
  set status = 'in_progress'::public.project_status
  where p.id = p_project_id and p.status <> 'in_progress'::public.project_status;

  -- Send notification and record workspace activity only if this is a newly assigned student
  if not v_student_already_active then
    insert into public.notifications(recipient_id, notification_type, title, body, action_url, metadata)
    values (
      p_student_id,
      'project_assignment',
      'Assigned to project: ' || v_project.title,
      coalesce(p_assignment_note, 'You have been assigned to ' || v_project.title || '. Access your workspace to begin collaborating.'),
      '/workspaces/' || v_workspace_id::text,
      jsonb_build_object(
        'project_id', p_project_id,
        'workspace_id', v_workspace_id,
        'assigned_by', v_actor,
        'role', v_member_role::text
      )
    );

    insert into public.workspace_activity(workspace_id, actor_id, event_type, summary, details)
    values (
      v_workspace_id,
      v_actor,
      'student_assigned',
      'A student was assigned to the project workspace',
      jsonb_build_object(
        'student_id', p_student_id,
        'role', v_member_role::text,
        'note', p_assignment_note
      )
    );
  end if;

  return query select v_workspace_id, v_application_id, v_member_role;
end;
$$;

-- ============================================================================
-- 4. PUBLIC SELECT POLICY FOR PROJECT-COVERS STORAGE BUCKET
-- ============================================================================

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'project_cover_read_public'
  ) then
    create policy project_cover_read_public on storage.objects
      for select to public
      using (bucket_id = 'project-covers');
  end if;
end;
$$;
