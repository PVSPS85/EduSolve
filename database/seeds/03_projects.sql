-- EduSolve Development Seed: 03_projects.sql
-- Prerequisites: Run 01_users_and_profiles.sql and 02_organizations.sql first.

do $$
declare
  v_ngo_rep uuid := '33333333-3333-3333-3333-333333333333';
  v_org_id uuid := 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  v_proj_id uuid := 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
  v_student1 uuid := '11111111-1111-1111-1111-111111111111';
  v_student2 uuid := '22222222-2222-2222-2222-222222222222';
begin
  if exists (select 1 from public.organizations where id = v_org_id) then

    -- 1. Project Opportunity
    insert into public.projects (
      id, organization_id, created_by, title, category, short_description,
      problem_statement, why_it_matters, objectives, required_skills,
      expected_deliverables, duration_weeks, work_mode, weekly_commitment_hours,
      team_size_min, team_size_max, status, published_at
    )
    values (
      v_proj_id,
      v_org_id,
      v_ngo_rep,
      'Offline-First Rural Student Attendance & Literacy Tracker',
      'Digital Literacy',
      'A lightweight Progressive Web App designed for rural learning centers with intermittent internet to track student attendance and literacy milestones.',
      'Our foundation operates 15 learning centers in rural Karnataka. Internet connectivity is sporadic. Center volunteers currently record attendance on paper notebooks which frequently get lost or damaged, preventing timely literacy interventions.',
      'Enables accurate progress monitoring for 500+ underprivileged children, helping donors and educators target literacy support where it is needed most.',
      array[
        'Build an offline-first PWA with local IndexedDB storage',
        'Implement background synchronization when connectivity is detected',
        'Create simple visual literacy assessment reporting cards'
      ],
      array['React', 'TypeScript', 'TailwindCSS', 'PostgreSQL', 'PWA / IndexedDB'],
      array[
        'PWA codebase with offline sync capabilities',
        'User manual with visual onboarding cards for volunteers',
        'Deployment guide'
      ],
      8,
      'remote',
      12.0,
      1,
      3,
      'published',
      now() - interval '7 days'
    )
    on conflict (id) do update set
      title = excluded.title,
      status = excluded.status,
      team_size_max = excluded.team_size_max;

    -- 2. Student Applications
    if exists (select 1 from public.student_profiles where user_id = v_student1) then
      insert into public.applications (
        project_id, student_id, intro_message, relevant_skills, portfolio_url, status, created_at
      )
      values (
        v_proj_id,
        v_student1,
        'I have hands-on experience building offline-first React applications and PWA caching strategies. Excited to contribute to rural education.',
        array['React', 'TypeScript', 'PostgreSQL'],
        'https://github.com/aarav-patel/pwa-demos',
        'submitted',
        now() - interval '5 days'
      )
      on conflict (project_id, student_id) do update set
        intro_message = excluded.intro_message,
        status = excluded.status;
    end if;

    if exists (select 1 from public.student_profiles where user_id = v_student2) then
      insert into public.applications (
        project_id, student_id, intro_message, relevant_skills, status, created_at
      )
      values (
        v_proj_id,
        v_student2,
        'I specialize in accessible UI design and high-contrast color palettes for non-technical volunteers. Would love to help design the interface.',
        array['UI/UX Design', 'TailwindCSS', 'Accessibility (a11y)'],
        'submitted',
        now() - interval '4 days'
      )
      on conflict (project_id, student_id) do update set
        intro_message = excluded.intro_message,
        status = excluded.status;
    end if;

  else
    raise notice 'Skipping project seeds: organization not found.';
  end if;
end;
$$;
