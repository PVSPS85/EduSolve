-- Stored Procedure: public.complete_project
-- Purpose: Organization representative marks project and workspace as completed.

create or replace function public.complete_project(p_workspace_id uuid)
returns table (project_id uuid, project_status public.project_status, workspace_status public.workspace_status)
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_project_id uuid;
  v_current_workspace_status public.workspace_status;
begin
  if v_user is null then raise exception using errcode = '28000', message = 'Authentication required'; end if;
  if not private.is_workspace_ngo_manager(p_workspace_id, v_user) then
    raise exception using errcode = '42501', message = 'Only an authorized NGO representative can complete the project';
  end if;
  select w.project_id, w.status into v_project_id, v_current_workspace_status
  from public.project_workspaces w where w.id = p_workspace_id for update;
  if not found then raise exception using errcode = 'P0002', message = 'Workspace not found'; end if;
  if v_current_workspace_status <> 'completed'::public.workspace_status then
    update public.projects p set status = 'completed'::public.project_status, closed_at = coalesce(closed_at, now()) where p.id = v_project_id;
    update public.project_workspaces w set status = 'completed'::public.workspace_status where w.id = p_workspace_id;
    insert into public.workspace_activity(workspace_id, actor_id, event_type, summary, details)
    values (p_workspace_id, v_user, 'project_completed', 'The NGO marked the project as completed', jsonb_build_object('project_id', v_project_id));
  end if;
  return query select v_project_id, 'completed'::public.project_status, 'completed'::public.workspace_status;
end;
$$;
revoke all on function public.complete_project(uuid) from public, anon;
grant execute on function public.complete_project(uuid) to authenticated;
