import { supabase } from '../lib/supabase';
import { invokeEdgeFunction } from './api';
import {
  DailyProgressReport,
  TaskStatus,
  WorkspaceFile,
  WorkspaceProject,
  WorkspaceTask,
  WorkspaceTeamInvitation,
  WorkspaceTeamMember,
  WorkspaceUpdate,
} from '../types';

type DbTaskStatus = 'todo' | 'in_progress' | 'completed' | 'blocked';

interface DbProjectMemberRow {
  id: string;
  user_id: string;
  role: 'ngo_representative' | 'student_lead' | 'student_collaborator';
  status: string;
  profiles?: {
    id: string;
    display_name: string;
    avatar_path: string | null;
  } | null;
}

interface DbWorkspaceTaskRow {
  id: string;
  workspace_id: string;
  title: string;
  description: string | null;
  assignee_id: string | null;
  deadline: string | null;
  status: DbTaskStatus;
  completion_note: string | null;
  created_by: string;
  created_at: string;
}

interface DbWorkspaceActivityRow {
  id: string;
  workspace_id: string;
  actor_id: string | null;
  event_type: string;
  summary: string;
  created_at: string;
  profiles?: {
    id: string;
    display_name: string;
    avatar_path: string | null;
  } | null;
}

interface DbWorkspaceFileRow {
  id: string;
  workspace_id: string;
  uploaded_by: string;
  related_task_id: string | null;
  storage_path: string;
  original_file_name: string;
  mime_type: string;
  size_bytes: number;
  created_at: string;
  profiles?: {
    id: string;
    display_name: string;
    avatar_path: string | null;
  } | null;
}

interface DbProgressUpdateRow {
  id: string;
  workspace_id: string;
  author_id: string;
  report_date: string;
  completed_work: string;
  next_steps: string | null;
  blockers: string | null;
  related_task_id: string | null;
  github_url: string | null;
  created_at: string;
  updated_at: string;
  profiles?: {
    id: string;
    display_name: string;
    avatar_path: string | null;
  } | null;
}

interface DbWorkspaceInvitationRow {
  id: string;
  workspace_id: string;
  invited_by: string;
  invitee_id: string;
  invitation_message: string | null;
  status: 'pending' | 'accepted' | 'declined' | 'approved' | 'rejected' | 'cancelled';
  created_at: string;
  student_profiles?: {
    user_id: string;
    profiles?: {
      id: string;
      display_name: string;
      avatar_path: string | null;
    } | null;
  } | null;
  inviter?: {
    id: string;
    display_name: string;
  } | null;
}

interface DbWorkspaceRow {
  id: string;
  project_id: string;
  organization_id: string;
  status: 'active' | 'completed' | 'archived';
  created_at: string;
  projects?: {
    id: string;
    title: string;
    category: string;
    short_description: string;
    duration_weeks: number | null;
    weekly_commitment_hours: number | null;
    expected_deliverables: string[];
    cover_image_path: string | null;
  } | null;
  organizations?: {
    id: string;
    display_name: string;
    logo_path?: string | null;
  } | null;
  project_members?: DbProjectMemberRow[];
  workspace_tasks?: DbWorkspaceTaskRow[];
  workspace_activity?: DbWorkspaceActivityRow[];
  workspace_files?: DbWorkspaceFileRow[];
  progress_updates?: DbProgressUpdateRow[];
  workspace_invitations?: DbWorkspaceInvitationRow[];
  github_repositories?: Array<{
    id: string;
    repository_node_id: string;
    repository_full_name: string;
    repository_url: string;
    connection_status: 'connected' | 'disconnected' | 'error';
    github_events?: Array<{
      id: string;
      event_type: string;
      actor_login: string | null;
      event_title: string;
      event_url: string | null;
      occurred_at: string | null;
    }>;
  }> | {
    id: string;
    repository_node_id: string;
    repository_full_name: string;
    repository_url: string;
    connection_status: 'connected' | 'disconnected' | 'error';
    github_events?: Array<{
      id: string;
      event_type: string;
      actor_login: string | null;
      event_title: string;
      event_url: string | null;
      occurred_at: string | null;
    }>;
  } | null;
}

export const ALLOWED_WORKSPACE_MIME_TYPES = [
  'application/pdf',
  'text/plain',
  'application/zip',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export const MAX_WORKSPACE_FILE_BYTES = 52428800; // 50 MiB

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function fileExtensionLabel(fileName: string, mimeType: string): string {
  const parts = fileName.split('.');
  if (parts.length > 1) return parts[parts.length - 1].toUpperCase();
  if (mimeType === 'application/pdf') return 'PDF';
  if (mimeType.startsWith('image/')) return mimeType.split('/')[1].toUpperCase();
  return 'FILE';
}

const DEFAULT_COVER =
  'https://images.unsplash.com/photo-1522202176988-66273c2fd55f?crop=entropy&cs=tinysrgb&fit=crop&w=1080&q=80';
const DEFAULT_AVATAR =
  'https://images.unsplash.com/photo-1534528741775-53994a69daeb?crop=entropy&cs=tinysrgb&fit=crop&w=160&h=160';
const DEFAULT_NGO_AVATAR =
  'https://images.unsplash.com/photo-1582213782179-e0d53f98f2ca?crop=entropy&cs=tinysrgb&fit=crop&w=160&h=160';

function mapDbTaskStatus(status: DbTaskStatus): TaskStatus {
  return status === 'in_progress' ? 'in-progress' : status;
}

export function mapUiTaskStatusToDb(status: TaskStatus): DbTaskStatus {
  return status === 'in-progress' ? 'in_progress' : status;
}

function mapMemberRoleLabel(role: DbProjectMemberRow['role']): string {
  switch (role) {
    case 'ngo_representative':
      return 'Authorized NGO Representative';
    case 'student_lead':
      return 'Assigned Developer Lead';
    case 'student_collaborator':
      return 'Developer Collaborator';
  }
}

function mapWorkspaceRow(row: DbWorkspaceRow): WorkspaceProject {
  const activeMembers = (row.project_members ?? []).filter((m) => m.status === 'active');
  const rawTasks = row.workspace_tasks ?? [];

  const team: WorkspaceTeamMember[] = activeMembers.map((m) => {
    const assigned = rawTasks.filter((t) => t.assignee_id === m.user_id);
    const completed = assigned.filter((t) => t.status === 'completed');
    const isNgo = m.role === 'ngo_representative';
    const orgLogo = row.organizations?.logo_path;
    return {
      id: m.user_id,
      name: m.profiles?.display_name ?? (isNgo ? 'NPO Representative' : 'Professional Member'),
      role: mapMemberRoleLabel(m.role),
      isNgoLead: isNgo,
      avatar: m.profiles?.avatar_path || (isNgo ? orgLogo || DEFAULT_NGO_AVATAR : DEFAULT_AVATAR),
      affiliation: isNgo ? row.organizations?.display_name ?? 'Partner NPO' : 'Professional Volunteer',
      skills: [],
      assignedTasksCount: assigned.length,
      completedTasksCount: completed.length,
      contributionSummary: mapMemberRoleLabel(m.role),
    };
  });

  const memberById = new Map(team.map((m) => [m.id, m]));

  const tasks: WorkspaceTask[] = rawTasks.map((t) => {
    const assignee = t.assignee_id ? memberById.get(t.assignee_id) : undefined;
    return {
      id: t.id,
      title: t.title,
      description: t.description ?? '',
      assignedTo: {
        id: assignee?.id ?? t.assignee_id ?? 'unassigned',
        name: assignee?.name ?? 'Unassigned',
        avatar: assignee?.avatar ?? DEFAULT_AVATAR,
        role: assignee?.role ?? 'Team Member',
      },
      deadline: t.deadline ?? '',
      status: mapDbTaskStatus(t.status),
      priority: 'medium',
      completionNotes: t.completion_note ?? undefined,
    };
  });

  const completedTasks = tasks.filter((t) => t.status === 'completed').length;
  const progressPercent =
    tasks.length === 0 ? 0 : Math.round((completedTasks / tasks.length) * 100);

  const updates: WorkspaceUpdate[] = [...(row.workspace_activity ?? [])]
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .map((act) => ({
      id: act.id,
      author: {
        name: act.profiles?.display_name ?? 'Workspace Activity',
        role: act.event_type.replace(/_/g, ' '),
        avatar: act.profiles?.avatar_path || DEFAULT_NGO_AVATAR,
      },
      timestamp: new Date(act.created_at).toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      }),
      content: act.summary,
    }));

  const taskTitleById = new Map(tasks.map((t) => [t.id, t.title]));

  const files: WorkspaceFile[] = [...(row.workspace_files ?? [])]
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .map((f) => {
      const uploaderMember = memberById.get(f.uploaded_by);
      return {
        id: f.id,
        name: f.original_file_name,
        fileType: fileExtensionLabel(f.original_file_name, f.mime_type),
        size: formatFileSize(f.size_bytes),
        uploadedBy: {
          name: f.profiles?.display_name ?? uploaderMember?.name ?? 'Workspace Member',
          avatar: f.profiles?.avatar_path || uploaderMember?.avatar || DEFAULT_AVATAR,
          role: uploaderMember?.role ?? 'Team Member',
        },
        uploadDate: new Date(f.created_at).toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        }),
        relatedTask: f.related_task_id ? taskTitleById.get(f.related_task_id) : undefined,
        downloadUrl: f.storage_path,
      };
    });

  const dailyProgress: DailyProgressReport[] = [...(row.progress_updates ?? [])]
    .sort((a, b) => {
      const dateDiff = b.report_date.localeCompare(a.report_date);
      if (dateDiff !== 0) return dateDiff;
      return new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime();
    })
    .map((p) => {
      const authorMember = memberById.get(p.author_id);
      return {
        id: p.id,
        date: new Date(`${p.report_date}T00:00:00`).toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        }),
        submittedAt: new Date(p.updated_at).toLocaleString('en-US', {
          month: 'short',
          day: 'numeric',
          hour: 'numeric',
          minute: '2-digit',
        }),
        student: {
          name: p.profiles?.display_name ?? authorMember?.name ?? 'Developer Member',
          avatar: p.profiles?.avatar_path || authorMember?.avatar || DEFAULT_AVATAR,
        },
        completedToday: p.completed_work,
        nextSteps: p.next_steps ?? '',
        blockers: p.blockers ?? undefined,
        relatedTask: p.related_task_id ? taskTitleById.get(p.related_task_id) : undefined,
        githubLink: p.github_url ?? undefined,
        status: 'submitted',
      };
    });

  const teamInvitations: WorkspaceTeamInvitation[] = [...(row.workspace_invitations ?? [])]
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .map((inv) => {
      const statusMap: Record<DbWorkspaceInvitationRow['status'], WorkspaceTeamInvitation['status']> = {
        pending: 'Pending',
        accepted: 'Accepted',
        declined: 'Declined',
        approved: 'Approved',
        rejected: 'Rejected',
        cancelled: 'Declined',
      };
      return {
        id: inv.id,
        student: {
          id: inv.invitee_id,
          name: inv.student_profiles?.profiles?.display_name ?? 'Invited Developer',
          avatar: inv.student_profiles?.profiles?.avatar_path || DEFAULT_AVATAR,
          affiliation: 'Collegiate Volunteer',
        },
        invitedBy: inv.inviter?.display_name ?? 'Workspace Member',
        message: inv.invitation_message ?? undefined,
        status: statusMap[inv.status] ?? 'Pending',
      };
    });

  const ngoLead = team.find((m) => m.isNgoLead);
  const studentLead = team.find((m) => !m.isNgoLead);
  const durationWeeks = row.projects?.duration_weeks ?? 4;
  const weeklyHours = Number(row.projects?.weekly_commitment_hours ?? 5);

  const ghRepo = Array.isArray(row.github_repositories)
    ? row.github_repositories[0]
    : row.github_repositories;
  const ghEvents = (ghRepo?.github_events ?? [])
    .slice()
    .sort((a, b) => (b.occurred_at ?? '').localeCompare(a.occurred_at ?? ''))
    .map((ev) => ({
      id: ev.id,
      type: (ev.event_type === 'pull_request'
        ? 'Pull request opened'
        : ev.event_type === 'issue'
          ? 'Release published'
          : 'Commit pushed') as
        | 'Commit pushed'
        | 'Pull request opened'
        | 'Pull request merged'
        | 'Release published',
      title: ev.event_title,
      description: ev.event_title,
      contributor: ev.actor_login ?? 'GitHub Contributor',
      timestamp: ev.occurred_at
        ? new Date(ev.occurred_at).toLocaleString('en-US', {
            month: 'short',
            day: 'numeric',
            hour: 'numeric',
            minute: '2-digit',
          })
        : 'Recent',
      repositoryUrl: ev.event_url || ghRepo?.repository_url || 'https://github.com',
    }));

  return {
    id: row.id,
    title: row.projects?.title ?? 'Project Workspace',
    organization: row.organizations?.display_name ?? 'Partner Organization',
    organizationAvatar: row.organizations?.logo_path || DEFAULT_NGO_AVATAR,
    status:
      row.status === 'completed'
        ? 'Completed'
        : tasks.length > 0
          ? 'In Progress'
          : 'Planning',
    category: row.projects?.category ?? 'Community Project',
    startDate: new Date(row.created_at).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }),
    targetCompletionDate: `${durationWeeks} weeks`,
    progressPercent,
    headerImage: row.projects?.cover_image_path || DEFAULT_COVER,
    summary: row.projects?.short_description ?? '',
    authorizedRepresentative: ngoLead?.name ?? 'Authorized NPO Representative',
    assignedStudent: studentLead?.name ?? 'Assigned Professional',
    expectedCommitment: `${weeklyHours} hrs/week`,
    expectedDeliverables: row.projects?.expected_deliverables ?? [],
    tasks,
    files,
    team,
    updates,
    dailyProgress,
    teamInvitations,
    githubConnected: ghRepo?.connection_status === 'connected',
    githubRepository: ghRepo?.repository_full_name,
    githubEvents: ghEvents,
  };
}

const WORKSPACE_SELECT = `
  id, project_id, organization_id, status, created_at,
  projects (
    id, title, category, short_description, duration_weeks,
    weekly_commitment_hours, expected_deliverables, cover_image_path
  ),
  organizations ( id, display_name, logo_path ),
  project_members (
    id, user_id, role, status,
    profiles:user_id ( id, display_name, avatar_path )
  ),
  workspace_tasks (
    id, workspace_id, title, description, assignee_id, deadline,
    status, completion_note, created_by, created_at
  ),
  workspace_activity (
    id, workspace_id, actor_id, event_type, summary, created_at,
    profiles:actor_id ( id, display_name, avatar_path )
  ),
  workspace_files (
    id, workspace_id, uploaded_by, related_task_id, storage_path,
    original_file_name, mime_type, size_bytes, created_at,
    profiles:uploaded_by ( id, display_name, avatar_path )
  ),
  progress_updates (
    id, workspace_id, author_id, report_date, completed_work, next_steps,
    blockers, related_task_id, github_url, created_at, updated_at,
    profiles:author_id ( id, display_name, avatar_path )
  ),
  workspace_invitations (
    id, workspace_id, invited_by, invitee_id, invitation_message, status, created_at,
    student_profiles:invitee_id (
      user_id,
      profiles ( id, display_name, avatar_path )
    ),
    inviter:invited_by ( id, display_name )
  ),
  github_repositories (
    id, repository_node_id, repository_full_name, repository_url, connection_status,
    github_events ( id, event_type, actor_login, event_title, event_url, occurred_at )
  )
`;

export const workspaceService = {
  async fetchWorkspaces(): Promise<WorkspaceProject[]> {
    const { data, error } = await supabase
      .from('project_workspaces')
      .select(WORKSPACE_SELECT)
      .order('created_at', { ascending: false });

    if (error) throw new Error(error.message);
    return ((data ?? []) as unknown as DbWorkspaceRow[]).map(mapWorkspaceRow);
  },

  async fetchWorkspaceDetail(workspaceId: string): Promise<WorkspaceProject | null> {
    const { data, error } = await supabase
      .from('project_workspaces')
      .select(WORKSPACE_SELECT)
      .eq('id', workspaceId)
      .maybeSingle();

    if (error) throw new Error(error.message);
    if (!data) return null;
    return mapWorkspaceRow(data as unknown as DbWorkspaceRow);
  },

  async createTask(input: {
    workspaceId: string;
    title: string;
    description?: string;
    assigneeId?: string | null;
    deadline?: string | null;
  }) {
    const res = await invokeEdgeFunction<
      { task: DbWorkspaceTaskRow },
      {
        workspace_id: string;
        title: string;
        description?: string | null;
        assignee_id?: string | null;
        deadline?: string | null;
      }
    >('workspace-task-create', {
      workspace_id: input.workspaceId,
      title: input.title.trim(),
      description: input.description?.trim() || null,
      assignee_id: input.assigneeId && input.assigneeId !== 'unassigned' ? input.assigneeId : null,
      deadline: input.deadline?.trim() || null,
    });
    return res.task;
  },

  async updateTask(
    taskId: string,
    changes: {
      title?: string;
      description?: string | null;
      assigneeId?: string | null;
      deadline?: string | null;
      status?: TaskStatus;
      completionNote?: string | null;
    },
  ) {
    const payload: Record<string, unknown> = {};
    if (changes.title !== undefined) payload.title = changes.title.trim();
    if (changes.description !== undefined) payload.description = changes.description;
    if (changes.assigneeId !== undefined) {
      payload.assignee_id =
        changes.assigneeId && changes.assigneeId !== 'unassigned' ? changes.assigneeId : null;
    }
    if (changes.deadline !== undefined) payload.deadline = changes.deadline || null;
    if (changes.status !== undefined) payload.status = mapUiTaskStatusToDb(changes.status);
    if (changes.completionNote !== undefined) payload.completion_note = changes.completionNote;

    const res = await invokeEdgeFunction<
      { task: DbWorkspaceTaskRow },
      { task_id: string; changes: Record<string, unknown> }
    >('workspace-task-update', {
      task_id: taskId,
      changes: payload,
    });
    return res.task;
  },

  async deleteTask(taskId: string) {
    return invokeEdgeFunction<{ deleted_task_id: string; message: string }, { task_id: string }>(
      'workspace-task-delete',
      { task_id: taskId },
    );
  },

  async uploadWorkspaceFile(input: {
    workspaceId: string;
    file: File;
    relatedTaskId?: string | null;
  }) {
    if (input.file.size <= 0 || input.file.size > MAX_WORKSPACE_FILE_BYTES) {
      throw new Error('File size must be between 1 byte and 50 MiB.');
    }
    const allowedSet = new Set<string>(ALLOWED_WORKSPACE_MIME_TYPES);
    if (!allowedSet.has(input.file.type)) {
      throw new Error(
        'File type is not permitted. Allowed: PDF, DOCX, TXT, ZIP, JPEG, PNG, or WEBP.',
      );
    }

    const safeName = input.file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 180);
    const storagePath = `${input.workspaceId}/${Date.now()}-${safeName}`;

    const { error: uploadErr } = await supabase.storage
      .from('workspace-files')
      .upload(storagePath, input.file, {
        contentType: input.file.type,
        upsert: false,
      });

    if (uploadErr) {
      throw new Error(`Storage upload failed: ${uploadErr.message}`);
    }

    const res = await invokeEdgeFunction<
      { file: DbWorkspaceFileRow },
      {
        workspace_id: string;
        storage_path: string;
        original_file_name: string;
        mime_type: string;
        size_bytes: number;
        related_task_id?: string | null;
      }
    >('workspace-file-finalize', {
      workspace_id: input.workspaceId,
      storage_path: storagePath,
      original_file_name: input.file.name,
      mime_type: input.file.type,
      size_bytes: input.file.size,
      related_task_id: input.relatedTaskId || null,
    });

    return res.file;
  },

  async getWorkspaceFileSignedUrl(storagePath: string): Promise<string> {
    const { data, error } = await supabase.storage
      .from('workspace-files')
      .createSignedUrl(storagePath, 300);
    if (error || !data?.signedUrl) {
      throw new Error(error?.message || 'Unable to generate secure file link.');
    }
    return data.signedUrl;
  },

  async submitDailyProgress(input: {
    workspaceId: string;
    completedWork: string;
    nextSteps?: string | null;
    blockers?: string | null;
    relatedTaskId?: string | null;
    githubUrl?: string | null;
  }) {
    const res = await invokeEdgeFunction<
      { progress_update: DbProgressUpdateRow },
      {
        workspace_id: string;
        completed_work: string;
        next_steps?: string | null;
        blockers?: string | null;
        related_task_id?: string | null;
        github_url?: string | null;
      }
    >('workspace-progress-create', {
      workspace_id: input.workspaceId,
      completed_work: input.completedWork.trim(),
      next_steps: input.nextSteps?.trim() || null,
      blockers: input.blockers?.trim() || null,
      related_task_id: input.relatedTaskId || null,
      github_url: input.githubUrl?.trim() || null,
    });
    return res.progress_update;
  },

  async postManualUpdate(input: {
    workspaceId: string;
    summary: string;
    relatedTaskId?: string | null;
  }) {
    const res = await invokeEdgeFunction<
      { activity: DbWorkspaceActivityRow },
      { workspace_id: string; summary: string; related_task_id?: string | null }
    >('workspace-activity-create', {
      workspace_id: input.workspaceId,
      summary: input.summary.trim(),
      related_task_id: input.relatedTaskId || null,
    });
    return res.activity;
  },

  async createInvitation(input: {
    workspaceId: string;
    inviteeId: string;
    invitationMessage?: string | null;
  }) {
    const res = await invokeEdgeFunction<
      { invitation: DbWorkspaceInvitationRow },
      { workspace_id: string; invitee_id: string; invitation_message?: string | null }
    >('workspace-invitation-create', {
      workspace_id: input.workspaceId,
      invitee_id: input.inviteeId,
      invitation_message: input.invitationMessage?.trim() || null,
    });
    return res.invitation;
  },

  async respondInvitation(invitationId: string, accept: boolean) {
    const { data, error } = await supabase.rpc('respond_workspace_invitation', {
      p_invitation_id: invitationId,
      p_accept: accept,
    });
    if (error) throw new Error(error.message);
    return data;
  },

  async reviewInvitation(invitationId: string, approve: boolean) {
    const { data, error } = await supabase.rpc('review_workspace_invitation', {
      p_invitation_id: invitationId,
      p_approve: approve,
    });
    if (error) throw new Error(error.message);
    return data;
  },

  async searchInvitableStudents(workspaceId: string, query = '') {
    const res = await invokeEdgeFunction<
      {
        students: Array<{
          user_id: string;
          display_name: string;
          avatar_path: string | null;
          institution: string | null;
          degree_program: string | null;
          academic_year: string | null;
        }>;
      },
      { workspace_id: string; query: string; limit: number }
    >('workspace-student-search', {
      workspace_id: workspaceId,
      query: query.trim(),
      limit: 10,
    });
    return res.students ?? [];
  },

  async startGithubOAuth(workspaceId: string): Promise<string> {
    const res = await invokeEdgeFunction<
      { authorize_url: string },
      { workspace_id: string; redirect_origin: string }
    >('github-oauth-start', {
      workspace_id: workspaceId,
      redirect_origin: window.location.origin,
    });
    return res.authorize_url;
  },

  async listGithubRepos(workspaceId: string): Promise<{
    github_login: string | null;
    repositories: Array<{
      node_id: string;
      full_name: string;
      html_url: string;
      is_private: boolean;
      default_branch: string;
    }>;
  }> {
    return invokeEdgeFunction(
      `github-repos?workspace_id=${encodeURIComponent(workspaceId)}`,
      undefined,
      { method: 'GET' },
    );
  },

  async syncGithubRepository(input: {
    workspaceId: string;
    repositoryNodeId?: string;
    repositoryFullName?: string;
    repositoryUrl?: string;
  }) {
    return invokeEdgeFunction<
      { repository: { repository_full_name: string }; synced_count: number },
      {
        workspace_id: string;
        repository_node_id?: string;
        repository_full_name?: string;
        repository_url?: string;
      }
    >('github-sync', {
      workspace_id: input.workspaceId,
      ...(input.repositoryNodeId ? { repository_node_id: input.repositoryNodeId } : {}),
      ...(input.repositoryFullName ? { repository_full_name: input.repositoryFullName } : {}),
      ...(input.repositoryUrl ? { repository_url: input.repositoryUrl } : {}),
    });
  },

  async disconnectGithub(workspaceId: string) {
    return invokeEdgeFunction<{ disconnected: boolean }, { workspace_id: string }>(
      'github-disconnect',
      { workspace_id: workspaceId },
    );
  },
};
