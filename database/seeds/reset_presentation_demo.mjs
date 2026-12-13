/**
 * EduSolve — Safe Presentation Demo Dataset Reset (LOCAL ONLY)
 *
 * Deletes ONLY records inside the dedicated presentation UUID namespace
 * (d0000000-0000-4000-8000-*) in strict FK dependency order.
 * NEVER touches existing development accounts, projects, or workspace data.
 *
 * Usage (from repo root):
 *   node database/seeds/reset_presentation_demo.mjs
 */

import { execFileSync } from 'node:child_process';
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
  if (!serviceRoleKey) throw new Error('Missing local SERVICE_ROLE_KEY.');
  if (!url.includes('127.0.0.1') && !url.includes('localhost')) {
    throw new Error(`Refusing to reset non-local Supabase URL: ${url}`);
  }
  return { url, serviceRoleKey };
}

const { url, serviceRoleKey } = getLocalSupabaseConfig();
const supabase = createClient(url, serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const D = (n) => `d0000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const NGO_USERS = [101, 102, 103, 104, 105].map(D);
const ORGS = [201, 202, 203, 204, 205].map(D);
const STUDENTS = [301, 302, 303, 304, 305, 306, 307, 308, 309, 310].map(D);
const ALL_USERS = [...NGO_USERS, ...STUDENTS];
const PROJECTS = [401, 402, 403, 404, 405].map(D);
const WORKSPACE = D(601);
const CONVS = [1101, 1102].map(D);

async function delIn(table, col, values) {
  const { error } = await supabase.from(table).delete().in(col, values);
  if (error) console.warn(`Warning deleting ${table}: ${error.message}`);
}

async function main() {
  console.log('Resetting EDUSOLVE PRESENTATION DEMO dataset ONLY (local)...');
  await delIn('notifications', 'recipient_id', ALL_USERS);
  await delIn('messages', 'conversation_id', CONVS);
  await delIn('conversation_members', 'conversation_id', CONVS);
  await delIn('conversations', 'id', CONVS);
  await delIn('workspace_invitations', 'workspace_id', [WORKSPACE]);
  await delIn('workspace_activity', 'workspace_id', [WORKSPACE]);
  await delIn('progress_updates', 'workspace_id', [WORKSPACE]);
  await delIn('workspace_tasks', 'workspace_id', [WORKSPACE]);
  await delIn('project_members', 'workspace_id', [WORKSPACE]);
  await delIn('project_workspaces', 'id', [WORKSPACE]);
  await delIn('applications', 'project_id', PROJECTS);
  await delIn('projects', 'id', PROJECTS);
  await delIn('student_skills', 'student_id', STUDENTS);
  await delIn('student_profiles', 'user_id', STUDENTS);
  await delIn('organization_members', 'organization_id', ORGS);
  await delIn('organizations', 'id', ORGS);
  await delIn('profiles', 'id', ALL_USERS);

  for (const uid of ALL_USERS) {
    await supabase.auth.admin.deleteUser(uid);
  }
  console.log('SUCCESS: Presentation demo dataset removed. Development data untouched.');
}

main().catch((err) => {
  console.error('RESET FAILED:', err.message);
  process.exit(1);
});
