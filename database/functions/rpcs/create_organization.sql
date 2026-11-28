-- Stored Procedure: public.create_organization
-- Purpose: Atomically creates an organization, private registration record, and initial owner membership.

create or replace function public.create_organization(
  p_display_name text,
  p_legal_name text,
  p_registration_type public.organization_registration_type,
  p_registration_identifier text,
  p_official_email text,
  p_description text default null,
  p_mission text default null,
  p_focus_areas text[] default '{}',
  p_city text default null,
  p_region text default null,
  p_website_url text default null
)
returns table (organization_id uuid, verification_status public.organization_verification_status)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_org_id uuid;
begin
  if v_user is null then raise exception using errcode = '28000', message = 'Authentication required'; end if;
  if char_length(trim(coalesce(p_display_name,''))) < 2 or char_length(trim(coalesce(p_legal_name,''))) < 2 then
    raise exception using errcode = '22023', message = 'Organization and legal names are required';
  end if;
  if char_length(trim(coalesce(p_registration_identifier,''))) < 2 then
    raise exception using errcode = '22023', message = 'Registration identifier is required';
  end if;
  if position('@' in coalesce(p_official_email,'')) < 2 then
    raise exception using errcode = '22023', message = 'A valid official email is required';
  end if;
  insert into public.organizations(display_name, description, mission, focus_areas, city, region,
    website_url, verification_status, project_posting_enabled, created_by)
  values (trim(p_display_name), p_description, p_mission, coalesce(p_focus_areas,'{}'), p_city, p_region,
    p_website_url, 'pending_review', false, v_user)
  returning id into v_org_id;

  insert into public.organization_private_records(organization_id, legal_name, registration_type,
    registration_identifier, official_email, registered_state, submitted_at)
  values (v_org_id, trim(p_legal_name), p_registration_type, trim(p_registration_identifier),
    lower(trim(p_official_email)), p_region, now());

  insert into public.organization_members(organization_id, user_id, role, status, joined_at)
  values (v_org_id, v_user, 'owner', 'active', now());

  return query select v_org_id, 'pending_review'::public.organization_verification_status;
end;
$$;
revoke all on function public.create_organization(text,text,public.organization_registration_type,text,text,text,text,text[],text,text,text) from public, anon;
grant execute on function public.create_organization(text,text,public.organization_registration_type,text,text,text,text,text[],text,text,text) to authenticated;
