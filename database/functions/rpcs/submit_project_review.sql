-- Stored Procedure: public.submit_project_review
-- Purpose: Organization representative submits a multidimensional review of an active student upon project completion.

create or replace function public.submit_project_review(
  p_workspace_id uuid,
  p_student_id uuid,
  p_overall_rating smallint,
  p_quality_rating smallint default null,
  p_reliability_rating smallint default null,
  p_communication_rating smallint default null,
  p_teamwork_rating smallint default null,
  p_written_review text default null
)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_project_id uuid;
  v_org_id uuid;
  v_review_id uuid;
begin
  if v_user is null then raise exception using errcode = '28000', message = 'Authentication required'; end if;
  if not private.is_workspace_ngo_manager(p_workspace_id, v_user) then
    raise exception using errcode = '42501', message = 'Only the authorized NGO representative can review project work';
  end if;
  select w.project_id, w.organization_id into v_project_id, v_org_id
  from public.project_workspaces w where w.id = p_workspace_id and w.status = 'completed'::public.workspace_status;
  if not found then raise exception using errcode = '22023', message = 'Project must be completed before reviewing'; end if;
  if not exists (select 1 from public.project_members pm where pm.workspace_id = p_workspace_id
    and pm.user_id = p_student_id and pm.status = 'active'::public.workspace_member_status
    and pm.role in ('student_lead'::public.workspace_member_role, 'student_collaborator'::public.workspace_member_role)) then
    raise exception using errcode = '22023', message = 'Student must be an active member of the completed project';
  end if;
  insert into public.project_reviews(project_id, workspace_id, reviewer_id, reviewer_organization_id,
    reviewee_student_id, overall_rating, quality_rating, reliability_rating, communication_rating, teamwork_rating, written_review)
  values (v_project_id, p_workspace_id, v_user, v_org_id, p_student_id, p_overall_rating,
    p_quality_rating, p_reliability_rating, p_communication_rating, p_teamwork_rating, p_written_review)
  returning id into v_review_id;
  insert into public.notifications(recipient_id, notification_type, title, body, action_url, metadata)
  values (p_student_id, 'project_review', 'New project review', 'An NGO submitted feedback on your completed project.',
    '/profile/' || p_student_id::text, jsonb_build_object('review_id', v_review_id, 'project_id', v_project_id));
  return v_review_id;
end;
$$;
revoke all on function public.submit_project_review(uuid,uuid,smallint,smallint,smallint,smallint,smallint,text) from public, anon;
grant execute on function public.submit_project_review(uuid,uuid,smallint,smallint,smallint,smallint,smallint,text) to authenticated;
