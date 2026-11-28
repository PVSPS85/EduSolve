-- Stored Procedure: public.submit_progress_update
-- Purpose: Workspace member submits or edits their daily progress update.
--   Enforces one update per author per workspace per calendar date.

create or replace function public.submit_progress_update(
  p_workspace_id uuid,
  p_report_date date,
  p_completed_work text,
  p_next_steps text default null,
  p_blockers text default null,
  p_related_task_id uuid default null,
  p_github_url text default null
)
returns table (progress_update_id uuid, report_date date)
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_update_id uuid;
  v_existing boolean := false;
begin
  if v_user is null then raise exception using errcode = '28000', message = 'Authentication required'; end if;
  if not private.is_workspace_member(p_workspace_id, v_user) then
    raise exception using errcode = '42501', message = 'Workspace membership is required';
  end if;
  if p_related_task_id is not null and not exists (select 1 from public.workspace_tasks t
    where t.id = p_related_task_id and t.workspace_id = p_workspace_id) then
    raise exception using errcode = '22023', message = 'Related task does not belong to this workspace';
  end if;
  select pu.id into v_update_id from public.progress_updates pu
  where pu.workspace_id = p_workspace_id and pu.author_id = v_user
    and pu.report_date = coalesce(p_report_date, current_date) for update;
  v_existing := found;

  if v_existing then
    update public.progress_updates pu set completed_work = p_completed_work, next_steps = p_next_steps,
      blockers = p_blockers, related_task_id = p_related_task_id, github_url = p_github_url
    where pu.id = v_update_id;
  else
    insert into public.progress_updates(workspace_id, author_id, report_date, completed_work, next_steps, blockers, related_task_id, github_url)
    values (p_workspace_id, v_user, coalesce(p_report_date, current_date), p_completed_work, p_next_steps, p_blockers, p_related_task_id, p_github_url)
    returning id into v_update_id;
  end if;

  insert into public.workspace_activity(workspace_id, actor_id, event_type, summary, details)
  values (p_workspace_id, v_user, case when v_existing then 'progress_updated' else 'progress_submitted' end,
    case when v_existing then 'A daily progress update was edited' else 'A daily progress update was submitted' end,
    jsonb_build_object('progress_update_id', v_update_id, 'report_date', coalesce(p_report_date, current_date)));

  if not v_existing then
    insert into public.notifications(recipient_id, notification_type, title, body, action_url, metadata)
    select pm.user_id, 'progress_update', 'New project progress update',
      'A project member submitted a daily progress update.', '/workspaces/' || p_workspace_id::text,
      jsonb_build_object('workspace_id', p_workspace_id, 'progress_update_id', v_update_id)
    from public.project_members pm
    where pm.workspace_id = p_workspace_id and pm.status = 'active'::public.workspace_member_status and pm.user_id <> v_user;
  end if;

  return query select v_update_id, coalesce(p_report_date, current_date);
end;
$$;
revoke all on function public.submit_progress_update(uuid,date,text,text,text,uuid,text) from public, anon;
grant execute on function public.submit_progress_update(uuid,date,text,text,text,uuid,text) to authenticated;
