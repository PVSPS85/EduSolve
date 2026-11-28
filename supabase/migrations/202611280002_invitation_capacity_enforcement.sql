-- EduSolve Invitation Capacity Enforcement Migration
-- Migration: 202611280002_invitation_capacity_enforcement.sql
-- Applies after: 202611280001_security_hardening.sql
-- Purpose:
--   Enforce project team capacity limits (team_size_max) inside public.review_workspace_invitation.
--   Serializes invitation approvals against direct project assignments by acquiring an exclusive
--   row lock (FOR UPDATE) on the parent project row prior to active member evaluation.

create or replace function public.review_workspace_invitation(p_invitation_id uuid, p_approve boolean)
returns table (invitation_id uuid, invitation_status public.workspace_invitation_status)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_workspace_id uuid;
  v_invitee_id uuid;
  v_status public.workspace_invitation_status;
  v_project_id uuid;
  v_project public.projects%rowtype;
  v_invitee_already_active boolean := false;
  v_active_student_count integer;
begin
  if v_user is null then
    raise exception using errcode = '28000', message = 'Authentication required';
  end if;

  -- 1. Lock the invitation row to prevent concurrent review transitions
  select i.workspace_id, i.invitee_id, i.status into v_workspace_id, v_invitee_id, v_status
  from public.workspace_invitations i
  where i.id = p_invitation_id for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'Invitation not found';
  end if;

  -- 2. Validate NGO manager authorization
  if not private.is_workspace_ngo_manager(v_workspace_id, v_user) then
    raise exception using errcode = '42501', message = 'Only an authorized NGO representative can approve team membership';
  end if;

  -- 3. Validate invitation state (must be accepted by student)
  if v_status <> 'accepted'::public.workspace_invitation_status then
    raise exception using errcode = '22023', message = 'Student must accept before NGO review';
  end if;

  -- 4. Retrieve parent project ID
  select w.project_id into v_project_id
  from public.project_workspaces w
  where w.id = v_workspace_id;

  if not found then
    raise exception using errcode = 'P0002', message = 'Workspace not found';
  end if;

  -- 5. If approving, acquire row lock on projects to serialize against concurrent assignments/approvals
  if p_approve then
    select p.* into v_project
    from public.projects p
    where p.id = v_project_id for update;

    if not found then
      raise exception using errcode = 'P0002', message = 'Project not found';
    end if;

    -- Check if invitee is already an active member of this workspace
    select exists (
      select 1 from public.project_members pm
      where pm.workspace_id = v_workspace_id
        and pm.user_id = v_invitee_id
        and pm.status = 'active'::public.workspace_member_status
    ) into v_invitee_already_active;

    -- Enforce project team capacity limits
    if not v_invitee_already_active and v_project.team_size_max is not null then
      select count(*)::integer into v_active_student_count
      from public.project_members pm
      where pm.workspace_id = v_workspace_id
        and pm.status = 'active'::public.workspace_member_status
        and pm.role in ('student_lead'::public.workspace_member_role, 'student_collaborator'::public.workspace_member_role);

      if v_active_student_count >= v_project.team_size_max then
        raise exception using errcode = '22023', message = 'Project workspace has reached maximum team capacity';
      end if;
    end if;

    -- Verify no blocking between workspace members and the invitee
    if exists (
      select 1 from public.project_members pm
      where pm.workspace_id = v_workspace_id
        and pm.status = 'active'::public.workspace_member_status
        and private.is_blocked_pair(pm.user_id, v_invitee_id)
    ) then
      raise exception using errcode = '42501', message = 'A current workspace member has blocked this student';
    end if;
  end if;

  -- 6. Update invitation status
  update public.workspace_invitations
  set status = case when p_approve then 'approved'::public.workspace_invitation_status else 'rejected'::public.workspace_invitation_status end,
      reviewed_by = v_user,
      reviewed_at = now()
  where id = p_invitation_id;

  -- 7. Add student to workspace and group chat upon approval
  if p_approve then
    insert into public.project_members(workspace_id, user_id, role, status, added_by)
    values (v_workspace_id, v_invitee_id, 'student_collaborator'::public.workspace_member_role, 'active'::public.workspace_member_status, v_user)
    on conflict (workspace_id, user_id) do update
      set role = case when project_members.role = 'student_lead'::public.workspace_member_role then project_members.role else excluded.role end,
          status = 'active'::public.workspace_member_status;

    insert into public.conversation_members(conversation_id, user_id, status)
    select c.id, v_invitee_id, 'active'::public.conversation_member_status
    from public.conversations c
    join public.project_workspaces w on w.project_id = c.project_id
    where w.id = v_workspace_id and c.type = 'project_group'::public.conversation_type
    on conflict (conversation_id, user_id) do update set status = 'active'::public.conversation_member_status;
  end if;

  -- 8. Notifications and activity tracking
  insert into public.notifications(recipient_id, notification_type, title, body, action_url, metadata)
  values (
    v_invitee_id,
    'workspace_invitation_review',
    case when p_approve then 'Workspace access approved' else 'Workspace invitation declined by the organization' end,
    case when p_approve then 'You can now open the project workspace.' else 'The organization did not approve this workspace invitation.' end,
    case when p_approve then '/workspaces/' || v_workspace_id::text else '/workspace-invitations/' || p_invitation_id::text end,
    jsonb_build_object('invitation_id', p_invitation_id, 'workspace_id', v_workspace_id)
  );

  insert into public.workspace_activity(workspace_id, actor_id, event_type, summary, details)
  values (
    v_workspace_id,
    v_user,
    case when p_approve then 'member_approved' else 'member_rejected' end,
    case when p_approve then 'A new student was approved for workspace access' else 'A proposed team member was not approved' end,
    jsonb_build_object('invitation_id', p_invitation_id, 'student_id', v_invitee_id)
  );

  return query select p_invitation_id,
    case when p_approve then 'approved'::public.workspace_invitation_status else 'rejected'::public.workspace_invitation_status end;
end;
$$;

revoke all on function public.review_workspace_invitation(uuid, boolean) from public, anon;
grant execute on function public.review_workspace_invitation(uuid, boolean) to authenticated;
