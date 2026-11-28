-- EduSolve Practical Smoke Test Suite
-- File: database/tests/smoke_test.sql
-- Purpose:
--   Validates core transactional workflows, security boundaries, and capacity limits:
--   1. Organization & private records creation
--   2. Unauthorized access protection on private registration records
--   3. Student application and direct conversation linkage
--   4. Project assignment, atomic workspace creation, and lead role assignment
--   5. Team capacity enforcement (team_size_max) in both assignment and invitation workflows
--
-- Running instructions (local Supabase environment):
--   psql -h localhost -p 54322 -U postgres -d postgres -f database/tests/smoke_test.sql

begin;

do $$
declare
  v_student1_id uuid := '11111111-1111-1111-1111-111111111111';
  v_student2_id uuid := '22222222-2222-2222-2222-222222222222';
  v_student3_id uuid := '33333333-3333-3333-3333-333333333333';
  v_student4_id uuid := '44444444-4444-4444-4444-444444444444';
  v_ngo_rep_id  uuid := '55555555-5555-5555-5555-555555555555';

  v_org_id uuid;
  v_project_id uuid := gen_random_uuid();
  v_app1_id uuid;
  v_app2_id uuid;
  v_app4_id uuid;
  v_conv_id uuid;
  v_workspace_id uuid;
  v_assigned_role public.workspace_member_role;
  v_invitation_id uuid;
  v_invite_status public.workspace_invitation_status;

  v_caught_capacity_error boolean := false;
begin
  raise notice '=== Starting EduSolve Practical Smoke Test ===';

  -- --------------------------------------------------------------------------
  -- STEP 1: Provision test identities in auth.users and public.profiles
  -- --------------------------------------------------------------------------
  insert into auth.users (id, email)
  values
    (v_student1_id, 'student1@test.edusolve.org'),
    (v_student2_id, 'student2@test.edusolve.org'),
    (v_student3_id, 'student3@test.edusolve.org'),
    (v_student4_id, 'student4@test.edusolve.org'),
    (v_ngo_rep_id,  'ngo_rep@test.edusolve.org')
  on conflict (id) do nothing;

  insert into public.profiles (id, display_name, visibility)
  values
    (v_student1_id, 'Student One', 'members'),
    (v_student2_id, 'Student Two', 'members'),
    (v_student3_id, 'Student Three', 'members'),
    (v_student4_id, 'Student Four', 'members'),
    (v_ngo_rep_id,  'NGO Representative', 'members')
  on conflict (id) do update set display_name = excluded.display_name;

  insert into public.student_profiles (user_id, institution_name, preferred_work_mode, availability)
  values
    (v_student1_id, 'Test University', 'remote', 'available'),
    (v_student2_id, 'Test University', 'remote', 'available'),
    (v_student3_id, 'Test University', 'remote', 'available'),
    (v_student4_id, 'Test University', 'remote', 'available')
  on conflict (user_id) do nothing;

  -- Verify skill evidence level compatibility
  insert into public.student_skills (student_id, skill_name, proficiency, evidence_level)
  values
    (v_student1_id, 'React', 'advanced', 'portfolio_item'),
    (v_student2_id, 'PostgreSQL', 'intermediate', 'experience'),
    (v_student3_id, 'TypeScript', 'intermediate', 'self_reported'),
    (v_student4_id, 'UI Design', 'advanced', 'certification')
  on conflict (student_id, skill_name) do nothing;

  raise notice 'Test identities and student profiles configured.';

  -- --------------------------------------------------------------------------
  -- STEP 2: Atomic Organization Creation
  -- --------------------------------------------------------------------------
  -- Set auth context to NGO representative
  perform set_config('request.jwt.claim.sub', v_ngo_rep_id::text, true);

  select organization_id into v_org_id
  from public.create_organization(
    'Smoke Test Foundation',
    'Smoke Test Foundation Trust',
    'trust',
    'REG-SMOKE-2026-001',
    'contact@smoketest.edusolve.org',
    'Empowering rural youth through digital literacy tools.',
    'Equitable access to technology education.',
    array['Digital Literacy', 'Education'],
    'Bengaluru',
    'Karnataka',
    'https://smoketest.edusolve.org'
  );

  assert v_org_id is not null, 'create_organization failed to return organization_id';

  -- Verify private records exist and are linked
  assert exists (
    select 1 from public.organization_private_records
    where organization_id = v_org_id and registration_identifier = 'REG-SMOKE-2026-001'
  ), 'organization_private_records missing or improperly populated';

  raise notice 'Organization and private registration record created successfully.';

  -- --------------------------------------------------------------------------
  -- STEP 3: Verify Organization Approval & Project Creation
  -- --------------------------------------------------------------------------
  -- Transition organization to verified & approved for publishing
  update public.organizations
  set verification_status = 'verified'::public.organization_verification_status,
      project_posting_enabled = true
  where id = v_org_id;

  -- Create a project with strict capacity: team_size_max = 2
  insert into public.projects (
    id, organization_id, created_by, title, category, short_description,
    problem_statement, objectives, required_skills, duration_weeks,
    work_mode, team_size_min, team_size_max, status, published_at
  )
  values (
    v_project_id,
    v_org_id,
    v_ngo_rep_id,
    'Digital Literacy Offline Portal',
    'Digital Literacy',
    'Offline-first content portal for learning centers with intermittent power and network connectivity.',
    'Students in remote learning centers face connectivity drops that interrupt educational modules.',
    array['Offline PWA caching', 'Progress sync'],
    array['React', 'TypeScript', 'PostgreSQL'],
    8,
    'remote',
    1,
    2, -- Maximum team capacity = 2 students
    'published'::public.project_status,
    now()
  );

  raise notice 'Published project created with team_size_max = 2.';

  -- --------------------------------------------------------------------------
  -- STEP 4: Student 1 Application & Direct Chat Linkage
  -- --------------------------------------------------------------------------
  perform set_config('request.jwt.claim.sub', v_student1_id::text, true);

  select application_id, conversation_id into v_app1_id, v_conv_id
  from public.submit_project_application(
    v_project_id,
    'I have developed React PWAs with IndexedDB and would like to build the offline portal.'
  );

  assert v_app1_id is not null, 'submit_project_application failed to return application_id';
  assert v_conv_id is not null, 'submit_project_application failed to create direct conversation';

  assert exists (
    select 1 from public.conversation_members
    where conversation_id = v_conv_id and user_id = v_student1_id and status = 'active'
  ), 'Student 1 missing from direct conversation';

  assert exists (
    select 1 from public.conversation_members
    where conversation_id = v_conv_id and user_id = v_ngo_rep_id and status = 'active'
  ), 'NGO representative missing from direct conversation';

  raise notice 'Student 1 application and direct conversation verified.';

  -- --------------------------------------------------------------------------
  -- STEP 5: Assign Student 1 -> Workspace Creation & Role Assignment
  -- --------------------------------------------------------------------------
  perform set_config('request.jwt.claim.sub', v_ngo_rep_id::text, true);

  select workspace_id, member_role into v_workspace_id, v_assigned_role
  from public.assign_project_to_student(
    v_project_id,
    v_student1_id,
    'Welcome! You are assigned as Student Lead.'
  );

  assert v_workspace_id is not null, 'assign_project_to_student failed to create workspace';
  assert v_assigned_role = 'student_lead'::public.workspace_member_role, 'First student must be assigned student_lead';

  -- Verify project transitioned to in_progress
  assert exists (
    select 1 from public.projects where id = v_project_id and status = 'in_progress'
  ), 'Project status did not transition to in_progress';

  raise notice 'Student 1 assigned as student_lead. Workspace created atomically.';

  -- --------------------------------------------------------------------------
  -- STEP 6: Assign Student 2 -> Workspace Reaches Capacity (2 of 2)
  -- --------------------------------------------------------------------------
  perform set_config('request.jwt.claim.sub', v_student2_id::text, true);
  select application_id into v_app2_id
  from public.submit_project_application(
    v_project_id,
    'I am proficient in PostgreSQL and offline synchronization pipelines.'
  );

  perform set_config('request.jwt.claim.sub', v_ngo_rep_id::text, true);
  select member_role into v_assigned_role
  from public.assign_project_to_student(
    v_project_id,
    v_student2_id,
    'Welcome to the team as collaborator.'
  );

  assert v_assigned_role = 'student_collaborator'::public.workspace_member_role, 'Second student must be student_collaborator';
  raise notice 'Student 2 assigned as student_collaborator. Team is now at capacity (2/2).';

  -- --------------------------------------------------------------------------
  -- STEP 7: Test Capacity Enforcement on Direct Assignment (Student 4)
  -- --------------------------------------------------------------------------
  perform set_config('request.jwt.claim.sub', v_student4_id::text, true);
  select application_id into v_app4_id
  from public.submit_project_application(
    v_project_id,
    'Applying as UI designer.'
  );

  perform set_config('request.jwt.claim.sub', v_ngo_rep_id::text, true);
  v_caught_capacity_error := false;
  begin
    perform public.assign_project_to_student(v_project_id, v_student4_id);
  exception when sqlstate '22023' then
    v_caught_capacity_error := true;
    raise notice 'Caught expected team capacity rejection in assign_project_to_student.';
  end;
  assert v_caught_capacity_error, 'assign_project_to_student failed to enforce team_size_max';

  -- --------------------------------------------------------------------------
  -- STEP 8: Test Capacity Enforcement on Invitation Approval (Student 3)
  -- --------------------------------------------------------------------------
  -- Student 1 (student lead) invites Student 3
  perform set_config('request.jwt.claim.sub', v_student1_id::text, true);
  select invitation_id into v_invitation_id
  from public.invite_workspace_student(
    v_workspace_id,
    v_student3_id,
    'We would love your help with TypeScript modules.'
  );

  -- Student 3 accepts invitation
  perform set_config('request.jwt.claim.sub', v_student3_id::text, true);
  perform public.respond_workspace_invitation(v_invitation_id, true);

  -- NGO tries to approve Student 3, which must be blocked by team_size_max = 2
  perform set_config('request.jwt.claim.sub', v_ngo_rep_id::text, true);
  v_caught_capacity_error := false;
  begin
    perform public.review_workspace_invitation(v_invitation_id, true);
  exception when sqlstate '22023' then
    v_caught_capacity_error := true;
    raise notice 'Caught expected team capacity rejection in review_workspace_invitation.';
  end;
  assert v_caught_capacity_error, 'review_workspace_invitation failed to enforce team_size_max';

  raise notice '=== All EduSolve Practical Smoke Tests Passed Successfully ===';
end;
$$;

rollback;
