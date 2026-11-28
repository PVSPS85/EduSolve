-- Stored Procedure: public.invite_workspace_student
-- Purpose: Invite an EduSolve student to join an active workspace team.
--   Creates a pending invitation. Student acceptance is separate from NGO approval.

create or replace function public.invite_workspace_student(
  p_workspace_id uuid,
  p_invitee_id uuid,
  p_invitation_message text default null
)
returns table (invitation_id uuid, invitation_status public.workspace_invitation_status)
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_invitation_id uuid;
begin
  if v_user is null then raise exception using errcode = '28000', message = 'Authentication required'; end if;
  if not private.can_manage_workspace(p_workspace_id, v_user) then
    raise exception using errcode = '42501', message = 'You cannot invite members to this workspace';
  end if;
  if p_invitee_id = v_user then raise exception using errcode = '22023', message = 'You cannot invite yourself'; end if;
  if not exists (select 1 from public.student_profiles s where s.user_id = p_invitee_id) then
    raise exception using errcode = '22023', message = 'Invitee is not an eligible student';
  end if;
  if private.is_workspace_member(p_workspace_id, p_invitee_id) then
    raise exception using errcode = '23505', message = 'Student is already a workspace member';
  end if;
  if exists (select 1 from public.project_members pm where pm.workspace_id = p_workspace_id and pm.status = 'active'
    and private.is_blocked_pair(pm.user_id, p_invitee_id)) then
    raise exception using errcode = '42501', message = 'This student cannot be invited because a current member has blocked them';
  end if;
  insert into public.workspace_invitations(workspace_id, invited_by, invitee_id, invitation_message, status)
  values (p_workspace_id, v_user, p_invitee_id, left(p_invitation_message,1000), 'pending')
  returning id into v_invitation_id;

  insert into public.notifications(recipient_id, notification_type, title, body, action_url, metadata)
  values (p_invitee_id, 'workspace_invitation', 'You received a workspace invitation',
    coalesce(p_invitation_message, 'You were invited to collaborate on an EduSolve project.'),
    '/workspace-invitations/' || v_invitation_id::text,
    jsonb_build_object('workspace_id', p_workspace_id, 'invitation_id', v_invitation_id, 'invited_by', v_user));

  return query select v_invitation_id, 'pending'::public.workspace_invitation_status;
end;
$$;
revoke all on function public.invite_workspace_student(uuid,uuid,text) from public, anon;
grant execute on function public.invite_workspace_student(uuid,uuid,text) to authenticated;
