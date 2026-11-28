-- EduSolve Development Seed: 01_users_and_profiles.sql
-- Prerequisites:
--   In a local Supabase environment (e.g. `supabase start`), test users must first be created
--   via Supabase Auth CLI or GoTrue admin API so foreign keys to auth.users(id) succeed:
--   1. student1@edusolve.test (UUID: 11111111-1111-1111-1111-111111111111)
--   2. student2@edusolve.test (UUID: 22222222-2222-2222-2222-222222222222)
--   3. ngo_lead@edusolve.test (UUID: 33333333-3333-3333-3333-333333333333)
--   4. admin@edusolve.test    (UUID: 44444444-4444-4444-4444-444444444444)

-- If running in an environment where auth.users test rows have been inserted:
do $$
begin
  -- Verify auth users exist before seeding profiles
  if exists (select 1 from auth.users where id = '11111111-1111-1111-1111-111111111111') then

    -- 1. Profiles
    insert into public.profiles (id, display_name, bio, visibility)
    values
      ('11111111-1111-1111-1111-111111111111', 'Aarav Patel', 'Computer Science student passionate about rural digital literacy and educational tools.', 'members'),
      ('22222222-2222-2222-2222-222222222222', 'Diya Sharma', 'Frontend developer & UI designer focused on accessibility and local-language interfaces.', 'members'),
      ('33333333-3333-3333-3333-333333333333', 'Ramesh Rao', 'Program Director at Prerana Rural Learning Foundation.', 'members'),
      ('44444444-4444-4444-4444-444444444444', 'Platform Admin', 'EduSolve Trust & Safety Moderator.', 'private')
    on conflict (id) do update set
      display_name = excluded.display_name,
      bio = excluded.bio,
      visibility = excluded.visibility;

    -- 2. Student Profiles
    insert into public.student_profiles (user_id, institution_name, degree, study_year, preferred_work_mode, availability, availability_hours_per_week, city, country)
    values
      ('11111111-1111-1111-1111-111111111111', 'Indian Institute of Information Technology', 'B.Tech in Computer Science', 3, 'remote', 'available', 15, 'Bengaluru', 'India'),
      ('22222222-2222-2222-2222-222222222222', 'National Institute of Design', 'B.Des in Interaction Design', 2, 'hybrid', 'available', 10, 'Ahmedabad', 'India')
    on conflict (user_id) do update set
      institution_name = excluded.institution_name,
      degree = excluded.degree,
      study_year = excluded.study_year,
      preferred_work_mode = excluded.preferred_work_mode,
      availability = excluded.availability,
      availability_hours_per_week = excluded.availability_hours_per_week;

    -- 3. Student Skills (with evidence levels)
    insert into public.student_skills (student_id, skill_name, proficiency, evidence_level)
    values
      ('11111111-1111-1111-1111-111111111111', 'React', 'advanced', 'portfolio_item'),
      ('11111111-1111-1111-1111-111111111111', 'TypeScript', 'intermediate', 'experience'),
      ('11111111-1111-1111-1111-111111111111', 'PostgreSQL', 'intermediate', 'self_reported'),
      ('22222222-2222-2222-2222-222222222222', 'UI/UX Design', 'advanced', 'portfolio_item'),
      ('22222222-2222-2222-2222-222222222222', 'TailwindCSS', 'advanced', 'experience'),
      ('22222222-2222-2222-2222-222222222222', 'Accessibility (a11y)', 'intermediate', 'certification')
    on conflict (student_id, skill_name) do update set
      proficiency = excluded.proficiency,
      evidence_level = excluded.evidence_level;

    -- 4. Platform Admin
    insert into public.platform_admins (user_id)
    values ('44444444-4444-4444-4444-444444444444')
    on conflict (user_id) do nothing;

  else
    raise notice 'Skipping user profile seeds: test auth.users not found. Create auth users first via local Supabase test setup.';
  end if;
end;
$$;
