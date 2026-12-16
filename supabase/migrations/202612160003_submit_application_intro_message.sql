-- Persist the applicant's introductory message as a real chat message
-- atomically inside public.submit_project_application, using v_application_id
-- as the idempotency key so retries never create duplicate messages or conversations.

create or replace function public.submit_project_application(
  p_project_id uuid,
  p_intro_message text,
  p_relevant_skills text[] default '{}',
  p_portfolio_url text default null
)
returns table (application_id uuid, conversation_id uuid, application_status public.application_status)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_user uuid := auth.uid();
  v_project public.projects%rowtype;
  v_application_id uuid;
  v_conversation_id uuid;
  v_existing_status public.application_status;
begin
  if v_user is null then
    raise exception using errcode = '28000', message = 'Authentication required';
  end if;

  if char_length(coalesce(p_intro_message, '')) < 10 or char_length(p_intro_message) > 2000 then
    raise exception using errcode = '22023', message = 'Introduction must be between 10 and 2000 characters';
  end if;

  if not exists (select 1 from public.student_profiles s where s.user_id = v_user) then
    raise exception using errcode = '42501', message = 'A student profile is required to apply';
  end if;

  select p.* into v_project
  from public.projects p
  join public.organizations o on o.id = p.organization_id
  where p.id = p_project_id
    and p.status = 'published'
    and o.verification_status = 'verified'
    and o.project_posting_enabled = true;

  if not found then
    raise exception using errcode = 'P0002', message = 'Project is unavailable for applications';
  end if;

  if v_project.created_by = v_user then
    raise exception using errcode = '42501', message = 'Project owners cannot apply to their own project';
  end if;

  if private.is_blocked_pair(v_user, v_project.created_by) then
    raise exception using errcode = '42501', message = 'This conversation cannot be started due to a block setting';
  end if;

  select a.id, a.status into v_application_id, v_existing_status
  from public.applications a
  where a.project_id = p_project_id
    and a.student_id = v_user
  for update;

  if found then
    if v_existing_status = 'withdrawn' then
      update public.applications a
      set intro_message = p_intro_message,
          relevant_skills = coalesce(p_relevant_skills, '{}'),
          portfolio_url = p_portfolio_url,
          status = 'submitted',
          reviewed_by = null,
          reviewed_at = null,
          accepted_at = null
      where a.id = v_application_id;
    else
      raise exception using errcode = '23505', message = 'An application already exists for this project';
    end if;
  else
    insert into public.applications(project_id, student_id, intro_message, relevant_skills, portfolio_url)
    values (p_project_id, v_user, p_intro_message, coalesce(p_relevant_skills, '{}'), p_portfolio_url)
    returning id into v_application_id;
  end if;

  insert into public.conversations(type, project_id, organization_id, student_id, created_by)
  values ('direct', v_project.id, v_project.organization_id, v_user, v_user)
  on conflict (project_id, organization_id, student_id) where type = 'direct'
  do update set updated_at = now()
  returning id into v_conversation_id;

  insert into public.conversation_members(conversation_id, user_id, last_read_at)
  values (v_conversation_id, v_user, now())
  on conflict on constraint conversation_members_conversation_id_user_id_key
  do update set status = 'active', last_read_at = now();

  insert into public.conversation_members(conversation_id, user_id)
  values (v_conversation_id, v_project.created_by)
  on conflict on constraint conversation_members_conversation_id_user_id_key
  do update set status = 'active';

  insert into public.messages(conversation_id, sender_id, message_type, body, client_message_id)
  values (v_conversation_id, v_user, 'text'::public.message_type, trim(p_intro_message), v_application_id)
  on conflict (sender_id, client_message_id) where client_message_id is not null
  do nothing;

  return query
  select
    v_application_id,
    v_conversation_id,
    (select a.status from public.applications a where a.id = v_application_id);
end;
$$;

revoke all on function public.submit_project_application(uuid, text, text[], text) from public, anon;
grant execute on function public.submit_project_application(uuid, text, text[], text) to authenticated;
