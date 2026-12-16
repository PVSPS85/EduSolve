import { supabase } from '../lib/supabase';
import { invokeEdgeFunction } from './api';
import { ApplicationSubmission, DbApplicationStatus } from '../types';

interface DbApplicationRow {
  id: string;
  project_id: string;
  student_id: string;
  intro_message: string;
  relevant_skills: string[];
  portfolio_url: string | null;
  status: DbApplicationStatus;
  created_at: string;
  projects?: {
    id: string;
    title: string;
    status?: string;
    required_skills?: string[];
    organization_id: string;
    organizations?: {
      id: string;
      display_name: string;
    } | null;
  } | null;
  student_profiles?: {
    user_id: string;
    institution_name: string | null;
    degree: string | null;
    preferred_work_mode?: string | null;
    availability?: string | null;
    availability_hours_per_week?: number | null;
    city?: string | null;
    country?: string | null;
    portfolio_url?: string | null;
    github_url?: string | null;
    profiles?: {
      id: string;
      display_name: string;
      avatar_path: string | null;
      bio?: string | null;
    } | null;
    student_skills?: Array<{
      skill_name: string;
      proficiency: string | null;
    }>;
    student_portfolio_items?: Array<{
      id: string;
      title: string;
      description: string | null;
      url: string;
      technologies: string[];
    }>;
    student_experiences?: Array<{
      id: string;
      role_title: string;
      organization_or_project: string;
      start_date: string | null;
      end_date: string | null;
      description: string | null;
    }>;
    student_certifications?: Array<{
      id: string;
      title: string;
      issuer: string | null;
      issue_date: string | null;
    }>;
  } | null;
}

export function mapApplicationStatusToLabel(
  status: DbApplicationStatus,
): ApplicationSubmission['status'] {
  switch (status) {
    case 'submitted':
      return 'Submitted';
    case 'under_review':
      return 'Under Review';
    case 'accepted':
      return 'Accepted';
    case 'declined':
      return 'Declined';
    case 'withdrawn':
      return 'Withdrawn';
  }
}

function formatDbError(message: string, code?: string): Error {
  if (code === '23505' || message.toLowerCase().includes('already exists')) {
    return new Error('You have already submitted an application for this project.');
  }
  if (message.toLowerCase().includes('maximum team capacity')) {
    return new Error('This project workspace has reached its maximum developer team capacity.');
  }
  if (message.toLowerCase().includes('eligible application')) {
    return new Error('This student does not have an eligible application for assignment.');
  }
  return new Error(message);
}

function mapRowToSubmission(row: DbApplicationRow): ApplicationSubmission {
  const sp = row.student_profiles;
  const profile = sp?.profiles;
  const affiliationParts = [
    sp?.degree,
    sp?.institution_name,
  ].filter(Boolean);
  const locationParts = [sp?.city, sp?.country].filter(Boolean);

  return {
    id: row.id,
    projectId: row.project_id,
    projectTitle: row.projects?.title ?? 'Community Project',
    organization: row.projects?.organizations?.display_name ?? 'Community Partner',
    studentId: row.student_id,
    studentName: profile?.display_name ?? 'Professional Volunteer',
    studentEmail: 'Protected until workspace assignment',
    studentAvatar: profile?.avatar_path ?? undefined,
    studentAffiliation: affiliationParts.join(' · ') || 'Professional Volunteer',
    introMessage: row.intro_message,
    selectedSkills: row.relevant_skills ?? [],
    portfolioLink: row.portfolio_url ?? sp?.portfolio_url ?? undefined,
    committedHoursWeekly: true,
    submittedAt: new Date(row.created_at).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }),
    status: mapApplicationStatusToLabel(row.status),
    rawStatus: row.status,
    projectStatus: row.projects?.status,
    projectRequiredSkills: row.projects?.required_skills ?? [],
    studentBio: profile?.bio ?? undefined,
    studentHeadline: sp?.institution_name ?? undefined,
    studentDegree: sp?.degree ?? undefined,
    studentInstitution: sp?.institution_name ?? undefined,
    studentAvailability: sp?.availability ?? undefined,
    studentHoursPerWeek: sp?.availability_hours_per_week ?? null,
    studentWorkMode: sp?.preferred_work_mode ?? null,
    studentLocation: locationParts.join(', ') || undefined,
    studentGithubUrl: sp?.github_url ?? undefined,
    studentSkills: (sp?.student_skills ?? []).map((s) => ({
      name: s.skill_name,
      proficiency: s.proficiency,
    })),
    studentPortfolioItems: (sp?.student_portfolio_items ?? []).map((p) => ({
      id: p.id,
      title: p.title,
      description: p.description,
      url: p.url,
      technologies: p.technologies ?? [],
    })),
    studentExperiences: (sp?.student_experiences ?? []).map((e) => ({
      id: e.id,
      title: e.role_title,
      organization: e.organization_or_project,
      startDate: e.start_date,
      endDate: e.end_date,
      description: e.description,
    })),
    studentCertifications: (sp?.student_certifications ?? []).map((c) => ({
      id: c.id,
      name: c.title,
      issuer: c.issuer,
      issueDate: c.issue_date,
    })),
  };
}

export const applicationService = {
  async fetchStudentApplications(studentId: string): Promise<ApplicationSubmission[]> {
    const { data, error } = await supabase
      .from('applications')
      .select(
        `
        id, project_id, student_id, intro_message, relevant_skills, portfolio_url, status, created_at,
        projects (
          id, title, organization_id,
          organizations ( id, display_name )
        )
      `,
      )
      .eq('student_id', studentId)
      .order('created_at', { ascending: false });

    if (error) throw new Error(error.message);
    return ((data ?? []) as unknown as DbApplicationRow[]).map(mapRowToSubmission);
  },

  async fetchNgoApplications(organizationId: string): Promise<ApplicationSubmission[]> {
    const { data, error } = await supabase
      .from('applications')
      .select(
        `
        id, project_id, student_id, intro_message, relevant_skills, portfolio_url, status, created_at,
        projects!inner (
          id, title, status, required_skills, organization_id,
          organizations ( id, display_name )
        ),
        student_profiles (
          user_id, institution_name, degree, preferred_work_mode, availability,
          availability_hours_per_week, city, country, portfolio_url, github_url,
          profiles ( id, display_name, avatar_path, bio ),
          student_skills ( skill_name, proficiency ),
          student_portfolio_items ( id, title, description, url, technologies ),
          student_experiences ( id, role_title, organization_or_project, start_date, end_date, description ),
          student_certifications ( id, title, issuer, issue_date )
        )
      `,
      )
      .eq('projects.organization_id', organizationId)
      .order('created_at', { ascending: false });

    if (error) throw new Error(error.message);
    return ((data ?? []) as unknown as DbApplicationRow[]).map(mapRowToSubmission);
  },

  async submitApplication(input: {
    projectId: string;
    introMessage: string;
    relevantSkills: string[];
    portfolioUrl?: string;
  }): Promise<{
    applicationId: string;
    conversationId: string;
    status: DbApplicationStatus;
  }> {
    const { data, error } = await supabase.rpc('submit_project_application', {
      p_project_id: input.projectId,
      p_intro_message: input.introMessage.trim(),
      p_relevant_skills: input.relevantSkills,
      p_portfolio_url: input.portfolioUrl?.trim() || null,
    });

    if (error) {
      throw formatDbError(error.message, error.code);
    }

    const row = Array.isArray(data) ? data[0] : data;
    if (!row) {
      throw new Error('Application submission did not return a confirmation record.');
    }

    return {
      applicationId: row.application_id as string,
      conversationId: row.conversation_id as string,
      status: row.application_status as DbApplicationStatus,
    };
  },

  async decideApplication(
    applicationId: string,
    decision: 'under_review' | 'accepted' | 'declined',
    note?: string,
    requestInfo?: boolean,
  ): Promise<{ id: string; status: DbApplicationStatus }> {
    const res = await invokeEdgeFunction<
      { application: { id: string; status: DbApplicationStatus } },
      {
        application_id: string;
        decision: 'under_review' | 'accepted' | 'declined';
        note?: string | null;
        request_info?: boolean;
      }
    >('application-decision', {
      application_id: applicationId,
      decision,
      note: note ?? null,
      ...(requestInfo ? { request_info: true } : {}),
    });
    return res.application;
  },

  async assignProjectToStudent(input: {
    projectId: string;
    studentId: string;
    assignmentNote?: string;
  }): Promise<{
    workspaceId: string;
    applicationId: string;
    memberRole: string;
  }> {
    const { data, error } = await supabase.rpc('assign_project_to_student', {
      p_project_id: input.projectId,
      p_student_id: input.studentId,
      p_assignment_note: input.assignmentNote?.trim() || null,
    });

    if (error) {
      throw formatDbError(error.message, error.code);
    }

    const row = Array.isArray(data) ? data[0] : data;
    if (!row) {
      throw new Error('Assignment did not return a workspace confirmation record.');
    }

    return {
      workspaceId: row.workspace_id as string,
      applicationId: row.application_id as string,
      memberRole: row.member_role as string,
    };
  },
};
