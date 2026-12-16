import { supabase } from '../lib/supabase';
import { invokeEdgeFunction } from './api';
import { Project } from '../types';

export interface DbOrganizationJoin {
  id: string;
  display_name: string;
  city: string | null;
  region: string | null;
  country: string;
  logo_path: string | null;
  verification_status: string;
  project_posting_enabled: boolean;
  public_contact_email: string | null;
}

export interface DbProjectRow {
  id: string;
  organization_id: string;
  created_by: string;
  title: string;
  category: string;
  short_description: string;
  problem_statement: string;
  why_it_matters: string | null;
  objectives: string[];
  required_skills: string[];
  expected_deliverables: string[];
  duration_weeks: number | null;
  work_mode: 'remote' | 'onsite' | 'hybrid' | null;
  weekly_commitment_hours: number | null;
  team_size_min: number | null;
  team_size_max: number | null;
  constraints: string | null;
  material_expenses: string | null;
  cover_image_path: string | null;
  status: 'draft' | 'pending_review' | 'published' | 'in_progress' | 'closed' | 'completed' | 'archived';
  published_at: string | null;
  closed_at: string | null;
  created_at: string;
  organizations?: DbOrganizationJoin | null;
}

export interface ProjectCreateInput {
  organization_id: string;
  title: string;
  category: string;
  short_description: string;
  problem_statement: string;
  why_it_matters?: string | null;
  objectives?: string[];
  required_skills: string[];
  expected_deliverables?: string[];
  duration_weeks?: number;
  work_mode?: 'remote' | 'onsite' | 'hybrid';
  weekly_commitment_hours?: number;
  team_size_min?: number;
  team_size_max?: number;
  constraints?: string | null;
  material_expenses?: string | null;
  cover_image_path?: string | null;
}

export type ProjectUpdateChanges = Partial<Omit<ProjectCreateInput, 'organization_id'>>;

const DEFAULT_COVER_IMAGE =
  'https://images.unsplash.com/photo-1522202176988-66273c2fd55f?crop=entropy&cs=tinysrgb&fit=crop&w=1080&q=80';
const DEFAULT_ORG_AVATAR =
  'https://images.unsplash.com/photo-1582213782179-e0d53f98f2ca?crop=entropy&cs=tinysrgb&fit=crop&w=160&h=160';

function mapCategory(cat: string): Project['category'] {
  const valid: Project['category'][] = [
    'Digital Literacy',
    'STEM & Coding',
    'Resource Access',
    'Learning Tools',
    'Mentorship',
  ];
  return valid.includes(cat as Project['category'])
    ? (cat as Project['category'])
    : 'Learning Tools';
}

function mapWorkMode(mode: 'remote' | 'onsite' | 'hybrid' | null): Project['workMode'] {
  if (mode === 'onsite') return 'In-Person';
  if (mode === 'hybrid') return 'Hybrid';
  return 'Remote';
}

export function mapUiWorkModeToDb(mode: string): 'remote' | 'onsite' | 'hybrid' {
  if (mode === 'In-Person') return 'onsite';
  if (mode === 'Hybrid') return 'hybrid';
  return 'remote';
}

export function mapDbProjectToUi(row: DbProjectRow, currentUserOrgId?: string | null): Project {
  const org = row.organizations;
  const durationWeeks = row.duration_weeks ?? 4;
  const minTeam = row.team_size_min ?? 1;
  const maxTeam = row.team_size_max ?? minTeam;
  const weeklyHours = Number(row.weekly_commitment_hours ?? 5);
  const location = org
    ? [org.city, org.region, org.country].filter(Boolean).join(', ') || 'Remote'
    : 'Remote';

  return {
    id: row.id,
    organizationId: row.organization_id,
    status: row.status,
    publishedAt: row.published_at,
    teamSizeMin: minTeam,
    teamSizeMax: maxTeam,
    weeklyCommitmentHours: weeklyHours,
    title: row.title,
    organization: org?.display_name ?? 'Community Partner',
    organizationType: 'Verified Non-Profit Partner',
    organizationAvatar: org?.logo_path || DEFAULT_ORG_AVATAR,
    organizationCity: org?.city || org?.region || 'India',
    isVerified: org?.verification_status === 'verified',
    postingApproved: Boolean(org?.project_posting_enabled),
    verificationBadgeLabel:
      org?.verification_status === 'verified' ? 'Verified Partner' : 'Pending Verification',
    category: mapCategory(row.category),
    description: row.short_description,
    longDescription: row.problem_statement,
    image: row.cover_image_path || DEFAULT_COVER_IMAGE,
    imageAlt: row.title,
    skills: row.required_skills ?? [],
    duration: `${durationWeeks} weeks`,
    durationWeeks,
    commitment: `${weeklyHours} hrs/week`,
    workMode: mapWorkMode(row.work_mode),
    teamSize: minTeam === maxTeam ? `${minTeam} Developer` : `${minTeam}–${maxTeam} Developers`,
    location,
    whyItMatters: row.why_it_matters || row.short_description,
    objectives: row.objectives ?? [],
    expectedOutcome: row.expected_deliverables?.[0] || 'Delivered community solution',
    deliverables: row.expected_deliverables ?? [],
    constraints: row.constraints
      ? row.constraints.split('\n').map((s) => s.trim()).filter(Boolean)
      : [],
    supportingMaterials: [],
    volunteerExpectations: `Commit ~${weeklyHours} hrs/week for ${durationWeeks} weeks (${mapWorkMode(row.work_mode)}).`,
    materialExpenses: row.material_expenses || 'Zero direct material cost to developers.',
    organizationContact: {
      name: org?.display_name ?? 'Partner Coordinator',
      role: 'Authorized Representative',
      email: org?.public_contact_email || 'Contact via EduSolve Messaging',
    },
    isOwnListing: Boolean(currentUserOrgId && currentUserOrgId === row.organization_id),
  };
}

export const projectService = {
  async fetchPublishedProjects(options: {
    page?: number;
    pageSize?: number;
    organizationSearch?: string;
    currentUserOrgId?: string | null;
  } = {}): Promise<{ projects: Project[]; hasMore: boolean; totalCount: number }> {
    const page = options.page ?? 0;
    const pageSize = options.pageSize ?? 10;
    const from = page * pageSize;
    const to = from + pageSize - 1;
    const searchTerm = (options.organizationSearch ?? '').trim();

    const selectClause = searchTerm
      ? `
        id, organization_id, created_by, title, category, short_description, problem_statement,
        why_it_matters, objectives, required_skills, expected_deliverables, duration_weeks,
        work_mode, weekly_commitment_hours, team_size_min, team_size_max, constraints,
        material_expenses, cover_image_path, status, published_at, closed_at, created_at,
        organizations!inner (
          id, display_name, city, region, country, logo_path, verification_status,
          project_posting_enabled, public_contact_email
        )
      `
      : `
        id, organization_id, created_by, title, category, short_description, problem_statement,
        why_it_matters, objectives, required_skills, expected_deliverables, duration_weeks,
        work_mode, weekly_commitment_hours, team_size_min, team_size_max, constraints,
        material_expenses, cover_image_path, status, published_at, closed_at, created_at,
        organizations (
          id, display_name, city, region, country, logo_path, verification_status,
          project_posting_enabled, public_contact_email
        )
      `;

    let query = supabase
      .from('projects')
      .select(selectClause, { count: 'exact' })
      .eq('status', 'published');

    if (searchTerm) {
      query = query.ilike('organizations.display_name', `%${searchTerm}%`);
    }

    const { data, error, count } = await query
      .order('published_at', { ascending: false, nullsFirst: false })
      .order('created_at', { ascending: false })
      .range(from, to);

    if (error) {
      throw new Error(error.message);
    }

    const rows = (data ?? []) as unknown as DbProjectRow[];
    const totalCount = count ?? rows.length;
    const hasMore = from + rows.length < totalCount;
    return {
      projects: rows.map((row) => mapDbProjectToUi(row, options.currentUserOrgId)),
      hasMore,
      totalCount,
    };
  },

  async fetchProjectById(
    projectId: string,
    currentUserOrgId?: string | null,
  ): Promise<Project | null> {
    const { data, error } = await supabase
      .from('projects')
      .select(
        `
        id, organization_id, created_by, title, category, short_description, problem_statement,
        why_it_matters, objectives, required_skills, expected_deliverables, duration_weeks,
        work_mode, weekly_commitment_hours, team_size_min, team_size_max, constraints,
        material_expenses, cover_image_path, status, published_at, closed_at, created_at,
        organizations (
          id, display_name, city, region, country, logo_path, verification_status,
          project_posting_enabled, public_contact_email
        )
      `,
      )
      .eq('id', projectId)
      .maybeSingle();

    if (error) {
      throw new Error(error.message);
    }
    if (!data) return null;
    return mapDbProjectToUi(data as unknown as DbProjectRow, currentUserOrgId);
  },

  async fetchOrganizationProjects(organizationId: string, includeAllStatuses = false): Promise<Project[]> {
    let query = supabase
      .from('projects')
      .select(
        `
        id, organization_id, created_by, title, category, short_description, problem_statement,
        why_it_matters, objectives, required_skills, expected_deliverables, duration_weeks,
        work_mode, weekly_commitment_hours, team_size_min, team_size_max, constraints,
        material_expenses, cover_image_path, status, published_at, closed_at, created_at,
        organizations (
          id, display_name, city, region, country, logo_path, verification_status,
          project_posting_enabled, public_contact_email
        )
      `,
      )
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false });

    if (!includeAllStatuses) {
      query = query.eq('status', 'published');
    }

    const { data, error } = await query;
    if (error) {
      throw new Error(error.message);
    }

    return ((data ?? []) as unknown as DbProjectRow[]).map((row) =>
      mapDbProjectToUi(row, organizationId),
    );
  },

  async fetchSavedProjectIds(studentId: string): Promise<string[]> {
    const { data, error } = await supabase
      .from('student_saved_projects')
      .select('project_id')
      .eq('student_id', studentId);
    if (error) throw new Error(error.message);
    return (data ?? []).map((row) => row.project_id as string);
  },

  async toggleSavedProject(studentId: string, projectId: string, currentlySaved: boolean): Promise<boolean> {
    if (currentlySaved) {
      const { error } = await supabase
        .from('student_saved_projects')
        .delete()
        .eq('student_id', studentId)
        .eq('project_id', projectId);
      if (error) throw new Error(error.message);
      return false;
    }

    const { error } = await supabase
      .from('student_saved_projects')
      .insert({ student_id: studentId, project_id: projectId });
    if (error) throw new Error(error.message);
    return true;
  },

  async fetchDismissedProjectIds(studentId: string): Promise<string[]> {
    const { data, error } = await supabase
      .from('project_dismissals')
      .select('project_id')
      .eq('student_id', studentId);
    if (error) throw new Error(error.message);
    return (data ?? []).map((row) => row.project_id as string);
  },

  async dismissProject(studentId: string, projectId: string): Promise<void> {
    const { error } = await supabase
      .from('project_dismissals')
      .insert({ student_id: studentId, project_id: projectId });
    if (error && error.code !== '23505') throw new Error(error.message);
  },

  async undismissProject(studentId: string, projectId: string): Promise<void> {
    const { error } = await supabase
      .from('project_dismissals')
      .delete()
      .eq('student_id', studentId)
      .eq('project_id', projectId);
    if (error) throw new Error(error.message);
  },

  async createDraftProject(input: ProjectCreateInput): Promise<Project> {
    const res = await invokeEdgeFunction<{ project: DbProjectRow }, ProjectCreateInput>(
      'project-create',
      input,
    );
    return mapDbProjectToUi(res.project, input.organization_id);
  },

  async updateProject(projectId: string, changes: ProjectUpdateChanges): Promise<Project> {
    const res = await invokeEdgeFunction<
      { project: DbProjectRow },
      { project_id: string; changes: ProjectUpdateChanges }
    >('project-update', { project_id: projectId, changes });
    return mapDbProjectToUi(res.project, res.project.organization_id);
  },

  async publishProject(projectId: string): Promise<Project> {
    const res = await invokeEdgeFunction<{ project: DbProjectRow }, { project_id: string }>(
      'project-publish',
      { project_id: projectId },
    );
    return mapDbProjectToUi(res.project, res.project.organization_id);
  },

  async closeProject(projectId: string): Promise<Project> {
    const res = await invokeEdgeFunction<{ project: DbProjectRow }, { project_id: string }>(
      'project-close',
      { project_id: projectId },
    );
    return mapDbProjectToUi(res.project, res.project.organization_id);
  },

  async deleteProject(projectId: string): Promise<{ deleted: boolean; project_id: string; title: string }> {
    return invokeEdgeFunction<
      { deleted: boolean; project_id: string; title: string },
      { project_id: string }
    >('project-delete', { project_id: projectId });
  },
};
