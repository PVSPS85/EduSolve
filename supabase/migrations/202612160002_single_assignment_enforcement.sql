-- Enforce atomic single-assignment per project in public.assign_project_to_student
-- Preserves signature, return type, SECURITY DEFINER, search_path, and RLS/membership invariants.

create or replace function public.assign_project_to_student(
  p_project_id uuid,
  p_student_id uuid,
  p_assignment_note text default null
)
returns table (
  workspace_id uuid,
  application_id uuid,
  member_role public.workspace_member_role
)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_actor uuid := auth.uid();
  v_project record;
  v_application_id uuid;
  v_application_status public.application_status;
  v_workspace_id uuid;
  v_group_conversation_id uuid;
  v_member_role public.workspace_member_role := 'student_lead';
  v_student_already_active boolean := false;
  v_other_student_assigned boolean := false;
begin
  if v_actor is null then
    raise exception using errcode = '42501', message = 'Authentication required';
  end if;

  -- Lock project row first for atomic single-assignment check
  select p.* into v_project
  from public.projects p
  where p.id = p_project_id
  for update;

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

  if not exists (
    select 1 from public.student_profiles sp
    where sp.user_id = p_student_id
  ) then
    raise exception using errcode = '22023', message = 'Target user does not have a student profile';
  end if;

  if private.is_blocked_pair(v_actor, p_student_id) or private.is_blocked_pair(v_project.created_by, p_student_id) then
    raise exception using errcode = '42501', message = 'Cannot assign project due to a user block setting';
  end if;

  if v_project.status <> 'published'::public.project_status then
    raise exception using errcode = '22023', message = 'Project has already been assigned or is not open for assignment';
  end if;

  -- Lock student application
  select a.id, a.status into v_application_id, v_application_status
  from public.applications a
  where a.project_id = p_project_id and a.student_id = p_student_id
  for update;

  if not found or v_application_status not in ('submitted'::public.application_status, 'under_review'::public.application_status, 'accepted'::public.application_status) then
    raise exception using errcode = '22023', message = 'Student must have an eligible application for this project';
  end if;

  -- Create or retrieve the unique project workspace (1:1 invariant)
  insert into public.project_workspaces(project_id, organization_id, created_by, status)
  values (p_project_id, v_project.organization_id, v_actor, 'active'::public.workspace_status)
  on conflict on constraint project_workspaces_project_id_key do update set updated_at = now()
  returning id into v_workspace_id;

  -- Ensure no other student is already assigned to this workspace
  select exists (
    select 1 from public.project_members pm
    where pm.workspace_id = v_workspace_id
      and pm.status = 'active'::public.workspace_member_status
      and pm.role in ('student_lead'::public.workspace_member_role, 'student_collaborator'::public.workspace_member_role)
      and pm.user_id <> p_student_id
  ) into v_other_student_assigned;

  if v_other_student_assigned then
    raise exception using errcode = '22023', message = 'Project is already assigned to another student';
  end if;

  -- Check if the student is already an active member of this workspace
  select exists (
    select 1 from public.project_members pm
    where pm.workspace_id = v_workspace_id
      and pm.user_id = p_student_id
      and pm.status = 'active'::public.workspace_member_status
  ) into v_student_already_active;

  -- Ensure assigning NGO representative is an active workspace member
  insert into public.project_members(workspace_id, user_id, role, status, added_by)
  values (v_workspace_id, v_actor, 'ngo_representative'::public.workspace_member_role, 'active'::public.workspace_member_status, v_actor)
  on conflict on constraint project_members_workspace_id_user_id_key
  do update set status = 'active'::public.workspace_member_status;

  -- Ensure project group conversation exists
  insert into public.conversations(type, project_id, organization_id, student_id, created_by)
  values ('project_group'::public.conversation_type, p_project_id, v_project.organization_id, null, v_actor)
  on conflict (project_id, organization_id) where type = 'project_group'::public.conversation_type
  do update set updated_at = now()
  returning id into v_group_conversation_id;

  insert into public.conversation_members(conversation_id, user_id, status)
  values (v_group_conversation_id, v_actor, 'active'::public.conversation_member_status)
  on conflict on constraint conversation_members_conversation_id_user_id_key
  do update set status = 'active'::public.conversation_member_status;

  -- Upsert student workspace membership as lead
  insert into public.project_members(workspace_id, user_id, role, status, added_by)
  values (v_workspace_id, p_student_id, v_member_role, 'active'::public.workspace_member_status, v_actor)
  on conflict on constraint project_members_workspace_id_user_id_key do update
    set status = 'active'::public.workspace_member_status,
        role = case when project_members.role = 'student_lead'::public.workspace_member_role then project_members.role else excluded.role end;

  -- Add student to group conversation
  insert into public.conversation_members(conversation_id, user_id, status)
  values (v_group_conversation_id, p_student_id, 'active'::public.conversation_member_status)
  on conflict on constraint conversation_members_conversation_id_user_id_key
  do update set status = 'active'::public.conversation_member_status;

  -- Ensure direct conversation access between actor and student
  insert into public.conversation_members(conversation_id, user_id, status)
  select c.id, v_actor, 'active'::public.conversation_member_status
  from public.conversations c
  where c.type = 'direct'::public.conversation_type
    and c.project_id = p_project_id
    and c.organization_id = v_project.organization_id
    and c.student_id = p_student_id
  on conflict on constraint conversation_members_conversation_id_user_id_key
  do update set status = 'active'::public.conversation_member_status;

  -- Update application status to accepted
  update public.applications a
  set status = 'accepted'::public.application_status,
      reviewed_by = v_actor,
      reviewed_at = coalesce(a.reviewed_at, now()),
      accepted_at = coalesce(a.accepted_at, now())
  where a.id = v_application_id;

  -- Mark project as assigned (in_progress) so it is removed from Explore and locked from further assignments
  update public.projects p
  set status = 'in_progress'::public.project_status
  where p.id = p_project_id;

  -- Send notification and record workspace activity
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

revoke all on function public.assign_project_to_student(uuid, uuid, text) from public, anon;
grant execute on function public.assign_project_to_student(uuid, uuid, text) to authenticated;
