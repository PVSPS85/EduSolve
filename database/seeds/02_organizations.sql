-- EduSolve Development Seed: 02_organizations.sql
-- Prerequisites: Run 01_users_and_profiles.sql first.

do $$
declare
  v_ngo_rep uuid := '33333333-3333-3333-3333-333333333333';
  v_org_id uuid := 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
begin
  if exists (select 1 from public.profiles where id = v_ngo_rep) then

    -- 1. Organization Directory Entry (Public)
    insert into public.organizations (
      id, display_name, slug, description, mission, focus_areas, city, region, country,
      website_url, public_contact_email, verification_status, project_posting_enabled, created_by
    )
    values (
      v_org_id,
      'Prerana Rural Learning Foundation',
      'prerana-rural-learning',
      'Non-profit dedicated to bridging educational inequalities across rural and semi-urban communities through community tech centers.',
      'To provide equitable digital learning tools for children in under-resourced public schools.',
      array['Digital Literacy', 'STEM & Coding', 'Rural Education'],
      'Bengaluru',
      'Karnataka',
      'India',
      'https://prerana.example.org',
      'contact@prerana.example.org',
      'verified',
      true,
      v_ngo_rep
    )
    on conflict (id) do update set
      display_name = excluded.display_name,
      verification_status = excluded.verification_status,
      project_posting_enabled = excluded.project_posting_enabled;

    -- 2. Organization Private Records (Strictly Private)
    insert into public.organization_private_records (
      organization_id, legal_name, registration_type, registration_identifier,
      official_email, registered_state, submitted_at
    )
    values (
      v_org_id,
      'Prerana Rural Learning Foundation Trust',
      'trust',
      'TRUST-KA-2021-009841',
      'admin@prerana.example.org',
      'Karnataka',
      now() - interval '30 days'
    )
    on conflict (organization_id) do update set
      legal_name = excluded.legal_name,
      registration_identifier = excluded.registration_identifier;

    -- 3. Organization Membership
    insert into public.organization_members (organization_id, user_id, role, status, joined_at)
    values (v_org_id, v_ngo_rep, 'owner', 'active', now() - interval '30 days')
    on conflict (organization_id, user_id) do update set
      role = excluded.role,
      status = excluded.status;

  else
    raise notice 'Skipping organization seed: NGO representative profile not found.';
  end if;
end;
$$;
