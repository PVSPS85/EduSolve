-- EduSolve Development Seed: 04_workspace_demo.sql
-- Prerequisites: Run 01_users_and_profiles.sql, 02_organizations.sql, and 03_projects.sql first.

do $$
declare
  v_ngo_rep uuid := '33333333-3333-3333-3333-333333333333';
  v_org_id uuid := 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  v_proj_id uuid := 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
  v_workspace_id uuid := 'cccccccc-cccc-cccc-cccc-cccccccccccc';
  v_student1 uuid := '11111111-1111-1111-1111-111111111111';
  v_student2 uuid := '22222222-2222-2222-2222-222222222222';
  v_conv_id uuid := 'dddddddd-dddd-dddd-dddd-dddddddddddd';
  v_task1 uuid := 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee';
begin
  if exists (select 1 from public.projects where id = v_proj_id) and exists (select 1 from public.profiles where id = v_student1) then

    -- 1. Project Workspace (1:1 with project)
    insert into public.project_workspaces (id, project_id, organization_id, created_by, status)
    values (v_workspace_id, v_proj_id, v_org_id, v_ngo_rep, 'active')
    on conflict (project_id) do update set
      status = excluded.status;

    -- Update project status to in_progress
    update public.projects set status = 'in_progress' where id = v_proj_id;

    -- Update application status for student 1
    update public.applications set status = 'accepted', accepted_at = now()
    where project_id = v_proj_id and student_id = v_student1;

    -- 2. Workspace Members
    insert into public.project_members (workspace_id, user_id, role, status, added_by)
    values
      (v_workspace_id, v_ngo_rep, 'ngo_representative', 'active', v_ngo_rep),
      (v_workspace_id, v_student1, 'student_lead', 'active', v_ngo_rep)
    on conflict (workspace_id, user_id) do update set
      role = excluded.role,
      status = excluded.status;

    -- 3. Project Group Conversation
    insert into public.conversations (id, type, project_id, organization_id, student_id, created_by)
    values (v_conv_id, 'project_group', v_proj_id, v_org_id, null, v_ngo_rep)
    on conflict (project_id, organization_id) where type = 'project_group'
    do update set updated_at = now();

    insert into public.conversation_members (conversation_id, user_id, status)
    values
      (v_conv_id, v_ngo_rep, 'active'),
      (v_conv_id, v_student1, 'active')
    on conflict (conversation_id, user_id) do update set status = 'active';

    -- 4. Initial Workspace Tasks
    insert into public.workspace_tasks (
      id, workspace_id, title, description, assignee_id, deadline, status, created_by
    )
    values (
      v_task1,
      v_workspace_id,
      'Design local offline IndexedDB schema for attendance records',
      'Architect the client-side IndexedDB tables for students, attendance events, and sync queue flags.',
      v_student1,
      current_date + interval '7 days',
      'in_progress',
      v_ngo_rep
    )
    on conflict (id) do nothing;

    -- 5. Daily Progress Update
    insert into public.progress_updates (
      workspace_id, author_id, report_date, completed_work, next_steps, blockers, related_task_id
    )
    values (
      v_workspace_id,
      v_student1,
      current_date,
      'Set up Vite PWA plugin and defined Dexie.js schema for offline student records.',
      'Implement auto-sync worker to post batched attendance when navigator.onLine is true.',
      'Need sample field data format from learning center staff.',
      v_task1
    )
    on conflict (workspace_id, author_id, report_date) do update set
      completed_work = excluded.completed_work;

    -- 6. Workspace Activity Event
    insert into public.workspace_activity (workspace_id, actor_id, event_type, summary, details)
    values (
      v_workspace_id,
      v_student1,
      'progress_submitted',
      'A daily progress update was submitted',
      jsonb_build_object('report_date', current_date, 'task_id', v_task1)
    );

    -- 7. Team Invitation Demo (Student 1 invites Student 2)
    insert into public.workspace_invitations (
      workspace_id, invited_by, invitee_id, invitation_message, status
    )
    values (
      v_workspace_id,
      v_student1,
      v_student2,
      'Hi Diya, we would love your help with UI design and accessibility for the offline volunteer cards.',
      'pending'
    )
    on conflict do nothing;

  else
    raise notice 'Skipping workspace demo seeds: required project or student missing.';
  end if;
end;
$$;
