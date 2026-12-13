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
    profiles?: {
      id: string;
      display_name: string;
      avatar_path: string | null;
    } | null;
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
    return new Error('This project workspace has reached its maximum student team capacity.');
  }
  if (message.toLowerCase().includes('eligible application')) {
    return new Error('This student does not have an eligible application for assignment.');
  }
  return new Error(message);
}

function mapRowToSubmission(row: DbApplicationRow): ApplicationSubmission {
  const profile = row.student_profiles?.profiles;
  const affiliationParts = [
    row.student_profiles?.degree,
    row.student_profiles?.institution_name,
  ].filter(Boolean);

  return {
    id: row.id,
    projectId: row.project_id,
    projectTitle: row.projects?.title ?? 'Community Project',
    organization: row.projects?.organizations?.display_name ?? 'Community Partner',
    studentId: row.student_id,
    studentName: profile?.display_name ?? 'Student Volunteer',
    studentEmail: 'Protected until workspace assignment',
    studentAvatar: profile?.avatar_path ?? undefined,
    studentAffiliation: affiliationParts.join(' · ') || 'Collegiate Volunteer',
    introMessage: row.intro_message,
    selectedSkills: row.relevant_skills ?? [],
    portfolioLink: row.portfolio_url ?? undefined,
    committedHoursWeekly: true,
    submittedAt: new Date(row.created_at).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }),
    status: mapApplicationStatusToLabel(row.status),
    rawStatus: row.status,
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
          id, title, organization_id,
          organizations ( id, display_name )
        ),
        student_profiles (
          user_id, institution_name, degree,
          profiles ( id, display_name, avatar_path )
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
    decision: 'under_review' | 'declined',
    note?: string,
  ): Promise<{ id: string; status: DbApplicationStatus }> {
    const res = await invokeEdgeFunction<
      { application: { id: string; status: DbApplicationStatus } },
      { application_id: string; decision: 'under_review' | 'declined'; note?: string | null }
    >('application-decision', {
      application_id: applicationId,
      decision,
      note: note ?? null,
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
