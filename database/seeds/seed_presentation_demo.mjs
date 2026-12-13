/**
 * EduSolve — Idempotent Presentation Demo Dataset Seeder (LOCAL ONLY)
 *
 * Creates a completely isolated fictional presentation dataset using:
 * - Dedicated UUID namespace: d0000000-0000-4000-8000-000000000xxx
 * - Reserved fictional domain: @demo.edusolve.test
 * - Verification status: 'pending_review' (never falsely marked 'verified')
 * - Never modifies existing development users or records.
 * - Never hardcodes or prints secrets or passwords.
 *
 * Usage (from repo root):
 *   node database/seeds/seed_presentation_demo.mjs
 */

import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { createClient } = require('../../frontend/node_modules/@supabase/supabase-js');

function getLocalSupabaseConfig() {
  const raw = execFileSync('supabase', ['status', '-o', 'json'], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const jsonStart = raw.indexOf('{');
  const parsed = JSON.parse(jsonStart >= 0 ? raw.slice(jsonStart) : raw);
  const url = parsed.API_URL || parsed.api_url || 'http://127.0.0.1:54321';
  const serviceRoleKey = parsed.SERVICE_ROLE_KEY || parsed.service_role_key;
  if (!serviceRoleKey) {
    throw new Error('Could not resolve local SERVICE_ROLE_KEY from `supabase status -o json`.');
  }
  if (!url.includes('127.0.0.1') && !url.includes('localhost')) {
    throw new Error(`Refusing to seed non-local Supabase URL: ${url}`);
  }
  return { url, serviceRoleKey };
}

const { url: SUPABASE_URL, serviceRoleKey: SERVICE_ROLE_KEY } = getLocalSupabaseConfig();
const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const D = (suffix) => `d0000000-0000-4000-8000-${String(suffix).padStart(12, '0')}`;

const IDS = {
  ngoUsers: [D(101), D(102), D(103), D(104), D(105)],
  orgs: [D(201), D(202), D(203), D(204), D(205)],
  students: [D(301), D(302), D(303), D(304), D(305), D(306), D(307), D(308), D(309), D(310)],
  projects: [D(401), D(402), D(403), D(404), D(405)],
  apps: [D(501), D(502), D(503), D(504), D(505), D(506), D(507)],
  workspace: D(601),
  tasks: [D(701), D(702), D(703)],
  progress: [D(801), D(802)],
  activities: [D(901), D(902), D(903)],
  invitation: D(1001),
  convs: [D(1101), D(1102)],
  messages: [D(1201), D(1202), D(1203)],
  notifs: [D(1301), D(1302), D(1303)],
};

const NGOS = [
  {
    userId: IDS.ngoUsers[0],
    orgId: IDS.orgs[0],
    email: 'prerana.lead@demo.edusolve.test',
    leadName: 'Nandini Rao',
    displayName: 'Prerana Community Education Foundation',
    slug: 'demo-prerana-community-education',
    description: '[DEMO] Fictional presentation organization focused on rural mathematics and offline classroom learning.',
    mission: 'Expand equitable foundational education through practical, offline-first student tools.',
    focusAreas: ['Rural Education', 'Digital Literacy', 'STEM'],
    city: 'Bengaluru',
    region: 'Karnataka',
    website: 'https://prerana-demo.edusolve.test',
  },
  {
    userId: IDS.ngoUsers[1],
    orgId: IDS.orgs[1],
    email: 'greensteps.lead@demo.edusolve.test',
    leadName: 'Vikram Deshmukh',
    displayName: 'GreenSteps Foundation',
    slug: 'demo-greensteps-foundation',
    description: '[DEMO] Fictional presentation organization advancing neighborhood waste segregation and sustainability awareness.',
    mission: 'Build practical recycling habits across urban and semi-urban communities.',
    focusAreas: ['Environment', 'Sustainability', 'Waste Management'],
    city: 'Mysuru',
    region: 'Karnataka',
    website: 'https://greensteps-demo.edusolve.test',
  },
  {
    userId: IDS.ngoUsers[2],
    orgId: IDS.orgs[2],
    email: 'healthbridge.lead@demo.edusolve.test',
    leadName: 'Dr. Kavitha Menon',
    displayName: 'HealthBridge Community Initiative',
    slug: 'demo-healthbridge-initiative',
    description: '[DEMO] Fictional presentation organization sharing verified preventive healthcare awareness resources.',
    mission: 'Empower families with accessible, trustworthy community health guidance.',
    focusAreas: ['Healthcare Awareness', 'Public Health', 'Accessibility'],
    city: 'Hyderabad',
    region: 'Telangana',
    website: 'https://healthbridge-demo.edusolve.test',
  },
  {
    userId: IDS.ngoUsers[3],
    orgId: IDS.orgs[3],
    email: 'udaan.lead@demo.edusolve.test',
    leadName: 'Siddharth Kulkarni',
    displayName: 'Udaan Rural Development Trust',
    slug: 'demo-udaan-rural-trust',
    description: '[DEMO] Fictional presentation organization supporting rural development, employability, and digital literacy.',
    mission: 'Bridge the rural digital divide through hands-on youth mentoring and local training.',
    focusAreas: ['Rural Development', 'Digital Literacy', 'Social Impact'],
    city: 'Pune',
    region: 'Maharashtra',
    website: 'https://udaan-demo.edusolve.test',
  },
  {
    userId: IDS.ngoUsers[4],
    orgId: IDS.orgs[4],
    email: 'agrinext.lead@demo.edusolve.test',
    leadName: 'Senthil Murugan',
    displayName: 'AgriNext Social Foundation',
    slug: 'demo-agrinext-foundation',
    description: '[DEMO] Fictional presentation organization delivering agricultural technology and farmer advisory support.',
    mission: 'Bring data-informed crop planning and weather insights to smallholder farmers.',
    focusAreas: ['Agriculture', 'AgriTech', 'Farmer Support'],
    city: 'Coimbatore',
    region: 'Tamil Nadu',
    website: 'https://agrinext-demo.edusolve.test',
  },
];

const STUDENTS = [
  { id: IDS.students[0], email: 'aarav.patel@demo.edusolve.test', name: 'Aarav Patel', institution: 'RV College of Engineering', degree: 'B.E. Computer Science', year: 3, city: 'Bengaluru', mode: 'remote', hours: 10, bio: '[DEMO] Full-stack student interested in offline-first education platforms.', skills: ['React', 'TypeScript', 'Python', 'SQL'] },
  { id: IDS.students[1], email: 'diya.sharma@demo.edusolve.test', name: 'Diya Sharma', institution: 'NIT Surathkal', degree: 'B.Tech Information Technology', year: 4, city: 'Mangaluru', mode: 'hybrid', hours: 12, bio: '[DEMO] UI/UX enthusiast building accessible web experiences for rural learners.', skills: ['UI/UX', 'React', 'Communication'] },
  { id: IDS.students[2], email: 'rohan.mehta@demo.edusolve.test', name: 'Rohan Mehta', institution: 'COEP Technological University', degree: 'B.Tech Data Science', year: 3, city: 'Pune', mode: 'remote', hours: 8, bio: '[DEMO] Focused on applied machine learning and civic sustainability analytics.', skills: ['Python', 'Machine Learning', 'Data Analytics', 'SQL'] },
  { id: IDS.students[3], email: 'ananya.rao@demo.edusolve.test', name: 'Ananya Rao', institution: 'IIIT Hyderabad', degree: 'B.Tech Computer Science', year: 3, city: 'Hyderabad', mode: 'hybrid', hours: 10, bio: '[DEMO] Mobile developer passionate about public health awareness tools.', skills: ['Flutter', 'Firebase', 'UI/UX'] },
  { id: IDS.students[4], email: 'karthik.nair@demo.edusolve.test', name: 'Karthik Nair', institution: 'PSG College of Technology', degree: 'B.E. Software Engineering', year: 4, city: 'Coimbatore', mode: 'onsite', hours: 15, bio: '[DEMO] Backend developer supporting agricultural data dashboards.', skills: ['Node.js', 'SQL', 'Python'] },
  { id: IDS.students[5], email: 'sneha.reddy@demo.edusolve.test', name: 'Sneha Reddy', institution: 'VIT Vellore', degree: 'B.Tech Computer Science', year: 2, city: 'Hyderabad', mode: 'remote', hours: 6, bio: '[DEMO] Aspiring frontend engineer eager to contribute to community projects.', skills: ['React', 'Java', 'Communication'] },
  { id: IDS.students[6], email: 'arjun.kumar@demo.edusolve.test', name: 'Arjun Kumar', institution: 'PES University', degree: 'B.Tech AI & ML', year: 3, city: 'Bengaluru', mode: 'hybrid', hours: 10, bio: '[DEMO] Building practical ML models for environmental and agri-tech impact.', skills: ['Machine Learning', 'Python', 'Data Analytics'] },
  { id: IDS.students[7], email: 'meera.iyer@demo.edusolve.test', name: 'Meera Iyer', institution: 'Anna University', degree: 'B.E. Computer Science', year: 4, city: 'Chennai', mode: 'remote', hours: 12, bio: '[DEMO] Student project coordinator focused on digital inclusion programs.', skills: ['Project management', 'Communication', 'UI/UX'] },
  { id: IDS.students[8], email: 'rahul.verma@demo.edusolve.test', name: 'Rahul Verma', institution: 'MIT Manipal', degree: 'B.Tech Information Technology', year: 3, city: 'Manipal', mode: 'remote', hours: 8, bio: '[DEMO] Full-stack developer working with Node.js, React, and PostgreSQL.', skills: ['Node.js', 'React', 'SQL'] },
  { id: IDS.students[9], email: 'kavya.singh@demo.edusolve.test', name: 'Kavya Singh', institution: 'BITS Pilani', degree: 'B.E. Computer Science', year: 2, city: 'Pilani', mode: 'remote', hours: 8, bio: '[DEMO] Mobile & web builder exploring Java, Flutter, and civic education.', skills: ['Java', 'Flutter', 'Communication'] },
];

const PROJECTS = [
  {
    id: IDS.projects[0],
    orgId: IDS.orgs[0],
    createdBy: IDS.ngoUsers[0],
    title: 'Offline Mathematics Learning Platform for Rural Students',
    category: 'Education',
    short_description: '[DEMO] Build an offline-first learning platform for students with limited internet access.',
    problem_statement: 'Many rural middle-school students lack reliable internet connectivity for daily mathematics practice. Create an accessible offline-first learning platform with interactive drills and progress summaries.',
    why_it_matters: 'Ensures uninterrupted foundational numeracy practice in low-connectivity schools.',
    objectives: ['Deliver offline-ready lesson modules', 'Support interactive math drills', 'Summarize learner progress for teachers'],
    required_skills: ['React', 'Python', 'UI/UX'],
    expected_deliverables: ['Responsive offline-first web prototype', 'Sample Grade 6-8 practice modules', 'Educator usage guide'],
    duration_weeks: 6,
    work_mode: 'hybrid',
    weekly_commitment_hours: 6,
    team_size_min: 1,
    team_size_max: 4,
    status: 'published',
  },
  {
    id: IDS.projects[1],
    orgId: IDS.orgs[1],
    createdBy: IDS.ngoUsers[1],
    title: 'Smart Waste Segregation Awareness Platform',
    category: 'Environment',
    short_description: '[DEMO] Help communities understand waste segregation through an interactive educational platform.',
    problem_statement: 'Households frequently mix wet, dry, and recyclable waste due to unclear local guidelines. Build an interactive web platform with quizzes, visual guides, and analytics.',
    why_it_matters: 'Improves municipal recycling rates and reduces landfill contamination.',
    objectives: ['Create visual waste sorting guides', 'Add interactive awareness quizzes', 'Visualize community engagement metrics'],
    required_skills: ['React', 'Machine Learning', 'Data Analytics'],
    expected_deliverables: ['Interactive sorting web app', 'Waste classification demo module', 'Awareness insights dashboard'],
    duration_weeks: 5,
    work_mode: 'remote',
    weekly_commitment_hours: 5,
    team_size_min: 1,
    team_size_max: 3,
    status: 'published',
  },
  {
    id: IDS.projects[2],
    orgId: IDS.orgs[2],
    createdBy: IDS.ngoUsers[2],
    title: 'Community Health Awareness Application',
    category: 'Healthcare',
    short_description: '[DEMO] Create a platform for sharing verified public health awareness resources.',
    problem_statement: 'Community volunteers need a simple mobile-friendly tool to share verified preventive health, nutrition, and sanitation resources in local languages.',
    why_it_matters: 'Reduces health misinformation and improves preventive care outreach.',
    objectives: ['Organize verified health cards by topic', 'Support simple search and offline reading', 'Provide an intuitive accessible UI'],
    required_skills: ['Flutter', 'Firebase', 'UI/UX'],
    expected_deliverables: ['Mobile app prototype', 'Verified resource catalog schema', 'Volunteer handbook'],
    duration_weeks: 6,
    work_mode: 'remote',
    weekly_commitment_hours: 6,
    team_size_min: 1,
    team_size_max: 3,
    status: 'published',
  },
  {
    id: IDS.projects[3],
    orgId: IDS.orgs[3],
    createdBy: IDS.ngoUsers[3],
    title: 'Digital Literacy for Rural Communities',
    category: 'Social Impact',
    short_description: '[DEMO] Develop an accessible learning platform for basic digital skills.',
    problem_statement: 'First-time adult learners need clear, step-by-step lessons on digital payments safety, email basics, and accessing public services online.',
    why_it_matters: 'Builds safe digital confidence and economic independence for rural families.',
    objectives: ['Publish beginner-friendly digital safety modules', 'Track learner completion milestones', 'Provide facilitator checklists'],
    required_skills: ['React', 'Node.js', 'Communication'],
    expected_deliverables: ['Digital literacy web portal', 'Safety drill exercises', 'Facilitator training deck'],
    duration_weeks: 4,
    work_mode: 'hybrid',
    weekly_commitment_hours: 5,
    team_size_min: 1,
    team_size_max: 4,
    status: 'in_progress',
  },
  {
    id: IDS.projects[4],
    orgId: IDS.orgs[4],
    createdBy: IDS.ngoUsers[4],
    title: 'Smart Crop Advisory Dashboard',
    category: 'Agriculture',
    short_description: '[DEMO] Build a dashboard to present useful agricultural information to farming communities.',
    problem_statement: 'Smallholder farmers need a clear dashboard summarizing seasonal crop advisories, weather risk alerts, and soil health recommendations.',
    why_it_matters: 'Supports resilient crop decisions and reduces preventable yield loss.',
    objectives: ['Visualize seasonal crop recommendations', 'Display clear rainfall and alert trends', 'Generate farmer-ready summaries'],
    required_skills: ['Python', 'Data Analytics', 'Machine Learning'],
    expected_deliverables: ['Advisory dashboard prototype', 'Sample regional crop dataset', 'Insight summary report'],
    duration_weeks: 6,
    work_mode: 'remote',
    weekly_commitment_hours: 6,
    team_size_min: 1,
    team_size_max: 3,
    status: 'published',
  },
];

async function ensureAuthUser(id, email, displayName, role) {
  const { data: existing } = await supabase.auth.admin.getUserById(id);
  if (existing?.user) return existing.user;

  const password = process.env.DEMO_SEED_PASSWORD || crypto.randomBytes(24).toString('base64url');
  const { data, error } = await supabase.auth.admin.createUser({
    id,
    email,
    password,
    email_confirm: true,
    user_metadata: { display_name: displayName, demo_dataset: 'EDUSOLVE_PRESENTATION_DEMO', role },
  });
  if (error && !error.message.toLowerCase().includes('already')) {
    throw new Error(`createUser failed for ${email}: ${error.message}`);
  }
  return data?.user;
}

async function must(promise, label) {
  const { error } = await promise;
  if (error) throw new Error(`${label}: ${error.message}`);
}

async function main() {
  console.log('Seeding EDUSOLVE PRESENTATION DEMO dataset (local only)...');

  // 1. NGO Auth users + profiles + organizations + memberships
  for (const ngo of NGOS) {
    await ensureAuthUser(ngo.userId, ngo.email, ngo.leadName, 'ngo');
    await must(
      supabase.from('profiles').upsert({ id: ngo.userId, display_name: ngo.leadName, bio: `[DEMO] Lead at ${ngo.displayName}` }, { onConflict: 'id' }),
      `profile ${ngo.leadName}`,
    );
    await must(
      supabase.from('organizations').upsert({
        id: ngo.orgId,
        display_name: ngo.displayName,
        slug: ngo.slug,
        description: ngo.description,
        mission: ngo.mission,
        focus_areas: ngo.focusAreas,
        city: ngo.city,
        region: ngo.region,
        country: 'India',
        website_url: ngo.website,
        public_contact_email: ngo.email,
        verification_status: 'pending_review',
        project_posting_enabled: true,
        created_by: ngo.userId,
      }, { onConflict: 'id' }),
      `org ${ngo.displayName}`,
    );
    await must(
      supabase.from('organization_members').upsert({
        organization_id: ngo.orgId,
        user_id: ngo.userId,
        role: 'owner',
        status: 'active',
        joined_at: new Date().toISOString(),
      }, { onConflict: 'organization_id,user_id' }),
      `org member ${ngo.displayName}`,
    );
  }

  // 2. Student Auth users + profiles + student_profiles + skills
  for (const s of STUDENTS) {
    await ensureAuthUser(s.id, s.email, s.name, 'student');
    await must(
      supabase.from('profiles').upsert({ id: s.id, display_name: s.name, bio: s.bio }, { onConflict: 'id' }),
      `profile ${s.name}`,
    );
    await must(
      supabase.from('student_profiles').upsert({
        user_id: s.id,
        institution_name: s.institution,
        degree: s.degree,
        study_year: s.year,
        preferred_work_mode: s.mode,
        availability: 'available',
        availability_hours_per_week: s.hours,
        city: s.city,
        country: 'India',
      }, { onConflict: 'user_id' }),
      `student_profile ${s.name}`,
    );
    for (const skill of s.skills) {
      await must(
        supabase.from('student_skills').upsert({
          student_id: s.id,
          skill_name: skill,
          proficiency: 'intermediate',
        }, { onConflict: 'student_id,skill_name' }),
        `skill ${s.name}/${skill}`,
      );
    }
  }

  // 3. Projects
  const now = new Date().toISOString();
  for (const p of PROJECTS) {
    await must(
      supabase.from('projects').upsert({
        id: p.id,
        organization_id: p.orgId,
        created_by: p.createdBy,
        title: p.title,
        category: p.category,
        short_description: p.short_description,
        problem_statement: p.problem_statement,
        why_it_matters: p.why_it_matters,
        objectives: p.objectives,
        required_skills: p.required_skills,
        expected_deliverables: p.expected_deliverables,
        duration_weeks: p.duration_weeks,
        work_mode: p.work_mode,
        weekly_commitment_hours: p.weekly_commitment_hours,
        team_size_min: p.team_size_min,
        team_size_max: p.team_size_max,
        status: p.status,
        published_at: now,
      }, { onConflict: 'id' }),
      `project ${p.title}`,
    );
  }

  // 4. Connected Applications (mix of submitted, under_review, accepted, declined)
  const apps = [
    { id: IDS.apps[0], project_id: IDS.projects[0], student_id: IDS.students[0], status: 'submitted', intro_message: '[DEMO] Interested in building offline math modules using React and IndexedDB.' },
    { id: IDS.apps[1], project_id: IDS.projects[0], student_id: IDS.students[1], status: 'under_review', intro_message: '[DEMO] I can design accessible UI/UX flows for rural middle-school students.' },
    { id: IDS.apps[2], project_id: IDS.projects[1], student_id: IDS.students[2], status: 'submitted', intro_message: '[DEMO] Strong background in ML and analytics for sustainability projects.' },
    { id: IDS.apps[3], project_id: IDS.projects[2], student_id: IDS.students[3], status: 'under_review', intro_message: '[DEMO] Experienced with Flutter and Firebase for mobile health apps.' },
    { id: IDS.apps[4], project_id: IDS.projects[3], student_id: IDS.students[7], status: 'accepted', intro_message: '[DEMO] Passionate about digital inclusion and facilitator training materials.' },
    { id: IDS.apps[5], project_id: IDS.projects[3], student_id: IDS.students[5], status: 'declined', intro_message: '[DEMO] Would love to assist with frontend updates for digital literacy.' },
    { id: IDS.apps[6], project_id: IDS.projects[4], student_id: IDS.students[4], status: 'submitted', intro_message: '[DEMO] Eager to build data-driven crop advisory APIs and dashboards.' },
  ];
  for (const a of apps) {
    await must(supabase.from('applications').upsert(a, { onConflict: 'project_id,student_id' }), `application ${a.id}`);
  }

  // 5. Workspace for Project 4 (Digital Literacy for Rural Communities)
  await must(
    supabase.from('project_workspaces').upsert({
      id: IDS.workspace,
      project_id: IDS.projects[3],
      organization_id: IDS.orgs[3],
      created_by: IDS.ngoUsers[3],
      status: 'active',
    }, { onConflict: 'project_id' }),
    'workspace',
  );
  await must(
    supabase.from('project_members').upsert({
      workspace_id: IDS.workspace,
      user_id: IDS.ngoUsers[3],
      role: 'ngo_representative',
      status: 'active',
      added_by: IDS.ngoUsers[3],
      joined_at: now,
    }, { onConflict: 'workspace_id,user_id' }),
    'workspace ngo member',
  );
  await must(
    supabase.from('project_members').upsert({
      workspace_id: IDS.workspace,
      user_id: IDS.students[7],
      role: 'student_lead',
      status: 'active',
      added_by: IDS.ngoUsers[3],
      joined_at: now,
    }, { onConflict: 'workspace_id,user_id' }),
    'workspace student member',
  );

  // 6. Tasks (completed, in_progress, todo)
  const tasks = [
    { id: IDS.tasks[0], workspace_id: IDS.workspace, title: 'Outline digital safety lesson modules', description: '[DEMO] Draft beginner curriculum for UPI and email safety.', assignee_id: IDS.students[7], status: 'completed', created_by: IDS.ngoUsers[3] },
    { id: IDS.tasks[1], workspace_id: IDS.workspace, title: 'Build interactive quiz cards in React', description: '[DEMO] Implement mobile-friendly practice quizzes.', assignee_id: IDS.students[7], status: 'in_progress', created_by: IDS.ngoUsers[3] },
    { id: IDS.tasks[2], workspace_id: IDS.workspace, title: 'Prepare facilitator checklist PDF', description: '[DEMO] Summarize session steps for community center staff.', assignee_id: IDS.ngoUsers[3], status: 'todo', created_by: IDS.ngoUsers[3] },
  ];
  for (const t of tasks) {
    await must(supabase.from('workspace_tasks').upsert(t, { onConflict: 'id' }), `task ${t.title}`);
  }

  // 7. Daily Progress Updates
  const today = new Date().toISOString().slice(0, 10);
  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  await must(
    supabase.from('progress_updates').upsert([
      { id: IDS.progress[0], workspace_id: IDS.workspace, author_id: IDS.students[7], report_date: yesterday, completed_work: '[DEMO] Finalized curriculum outline covering email and online safety.', next_steps: 'Start implementing interactive quiz cards.', blockers: 'None', related_task_id: IDS.tasks[0] },
      { id: IDS.progress[1], workspace_id: IDS.workspace, author_id: IDS.students[7], report_date: today, completed_work: '[DEMO] Built first 3 quiz card screens with accessible contrast.', next_steps: 'Add score feedback and share with NGO lead.', blockers: 'Need final regional wording confirmation.', related_task_id: IDS.tasks[1] },
    ], { onConflict: 'workspace_id,author_id,report_date' }),
    'progress_updates',
  );

  // 8. Workspace Activity
  await must(
    supabase.from('workspace_activity').upsert([
      { id: IDS.activities[0], workspace_id: IDS.workspace, actor_id: IDS.ngoUsers[3], event_type: 'student_assigned', summary: '[DEMO] Assigned Meera Iyer as Student Lead.' },
      { id: IDS.activities[1], workspace_id: IDS.workspace, actor_id: IDS.students[7], event_type: 'task_completed', summary: '[DEMO] Completed task: Outline digital safety lesson modules.' },
      { id: IDS.activities[2], workspace_id: IDS.workspace, actor_id: IDS.ngoUsers[3], event_type: 'manual_update', summary: '[DEMO] Weekly NGO check-in completed — pilot scheduled for next week.' },
    ], { onConflict: 'id' }),
    'workspace_activity',
  );

  // 9. Pending Team Invitation
  await must(
    supabase.from('workspace_invitations').upsert({
      id: IDS.invitation,
      workspace_id: IDS.workspace,
      invited_by: IDS.ngoUsers[3],
      invitee_id: IDS.students[8],
      invitation_message: '[DEMO] Join us to help integrate Node.js backend endpoints for digital literacy lessons.',
      status: 'pending',
    }, { onConflict: 'id' }),
    'workspace_invitations',
  );

  // 10. Conversations & Messages
  await must(
    supabase.from('conversations').upsert([
      { id: IDS.convs[0], type: 'project_group', project_id: IDS.projects[3], organization_id: IDS.orgs[3], created_by: IDS.ngoUsers[3] },
      { id: IDS.convs[1], type: 'direct', project_id: IDS.projects[0], organization_id: IDS.orgs[0], student_id: IDS.students[0], created_by: IDS.students[0] },
    ], { onConflict: 'id' }),
    'conversations',
  );
  await must(
    supabase.from('conversation_members').upsert([
      { conversation_id: IDS.convs[0], user_id: IDS.ngoUsers[3], status: 'active' },
      { conversation_id: IDS.convs[0], user_id: IDS.students[7], status: 'active' },
      { conversation_id: IDS.convs[1], user_id: IDS.ngoUsers[0], status: 'active' },
      { conversation_id: IDS.convs[1], user_id: IDS.students[0], status: 'active' },
    ], { onConflict: 'conversation_id,user_id' }),
    'conversation_members',
  );
  await must(
    supabase.from('messages').upsert([
      { id: IDS.messages[0], conversation_id: IDS.convs[0], sender_id: IDS.ngoUsers[3], message_type: 'text', body: '[DEMO] Welcome Meera! Please share the outline for the digital safety modules.' },
      { id: IDS.messages[1], conversation_id: IDS.convs[0], sender_id: IDS.students[7], message_type: 'text', body: '[DEMO] Shared the outline and started on the accessible quiz cards.' },
      { id: IDS.messages[2], conversation_id: IDS.convs[1], sender_id: IDS.students[0], message_type: 'text', body: '[DEMO] Hello! I applied to the offline math project and can share my IndexedDB prototype.' },
    ], { onConflict: 'id' }),
    'messages',
  );

  // 11. Notifications
  await must(
    supabase.from('notifications').upsert([
      { id: IDS.notifs[0], recipient_id: IDS.students[7], notification_type: 'project_assigned', title: '[DEMO] Assigned to Digital Literacy for Rural Communities', body: 'Open your workspace to view assigned tasks.', action_url: '/workspaces' },
      { id: IDS.notifs[1], recipient_id: IDS.students[8], notification_type: 'workspace_invitation', title: '[DEMO] Invitation to join Digital Literacy workspace', body: 'Udaan Rural Development Trust invited you to collaborate.', action_url: '/workspaces' },
      { id: IDS.notifs[2], recipient_id: IDS.ngoUsers[0], notification_type: 'application_submitted', title: '[DEMO] New application from Aarav Patel', body: 'Review application for Offline Mathematics Learning Platform.', action_url: '/explore' },
    ], { onConflict: 'id' }),
    'notifications',
  );

  console.log('SUCCESS: EDUSOLVE PRESENTATION DEMO seeded idempotently.');
}

main().catch((err) => {
  console.error('SEED FAILED:', err.message);
  process.exit(1);
});
