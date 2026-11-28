-- Stored Procedure: public.respond_workspace_invitation
-- Purpose: Student responds (accept / decline) to an open workspace invitation.
--   Acceptance changes status to 'accepted'. It does NOT grant workspace access yet.

create or replace function public.respond_workspace_invitation(p_invitation_id uuid, p_accept boolean)
returns public.workspace_invitation_status
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_workspace_id uuid;
  v_status public.workspace_invitation_status;
begin
  if v_user is null then raise exception using errcode = '28000', message = 'Authentication required'; end if;
  select i.workspace_id, i.status into v_workspace_id, v_status from public.workspace_invitations i
  where i.id = p_invitation_id and i.invitee_id = v_user for update;
  if not found then raise exception using errcode = 'P0002', message = 'Invitation not found'; end if;
  if v_status <> 'pending'::public.workspace_invitation_status then
    raise exception using errcode = '22023', message = 'Invitation is no longer pending';
  end if;

  update public.workspace_invitations
  set status = case when p_accept then 'accepted'::public.workspace_invitation_status else 'declined'::public.workspace_invitation_status end,
      responded_at = now()
  where id = p_invitation_id;

  insert into public.workspace_activity(workspace_id, actor_id, event_type, summary, details)
  values (v_workspace_id, v_user, case when p_accept then 'invitation_accepted' else 'invitation_declined' end,
    case when p_accept then 'A student accepted an invitation; organization approval is required' else 'A student declined an invitation' end,
    jsonb_build_object('invitation_id', p_invitation_id));

  return case when p_accept then 'accepted'::public.workspace_invitation_status else 'declined'::public.workspace_invitation_status end;
end;
$$;
revoke all on function public.respond_workspace_invitation(uuid,boolean) from public, anon;
grant execute on function public.respond_workspace_invitation(uuid,boolean) to authenticated;
