import React, { useEffect, useState } from 'react';
import {
  DailyProgressReport,
  GithubActivityEvent,
  WorkspaceProject,
  WorkspaceTask,
  WorkspaceFile,
  WorkspaceTeamMember,
  WorkspaceTeamInvitation,
  WorkspaceUpdate,
} from '../../types';
import { SAMPLE_WORKSPACE_PROJECT } from '../../data/workspaceData';
import { workspaceService } from '../../services/workspaceService';
import AlertBanner from '../auth/AlertBanner';
import WorkspaceHeader from './WorkspaceHeader';
import WorkspaceTabs, { WorkspaceTabId } from './WorkspaceTabs';
import WorkspaceOverviewTab from './WorkspaceOverviewTab';
import WorkspaceTasksTab from './WorkspaceTasksTab';
import WorkspaceFilesTab from './WorkspaceFilesTab';
import WorkspaceTeamTab from './WorkspaceTeamTab';
import WorkspaceUpdatesTab from './WorkspaceUpdatesTab';
import WorkspaceDailyProgressTab from './WorkspaceDailyProgressTab';
import WorkspaceGithubTab from './WorkspaceGithubTab';

export interface ProjectWorkspacePageProps {
  initialProject?: WorkspaceProject;
  userRole: 'student' | 'ngo';
  onToggleRole: () => void;
  onBackToFeed: () => void;
  onNavigateMessages: () => void;
  onStartCall: () => void;
  onOpenStudentProfile?: (name?: string) => void;
  onOpenNgoProfile?: (name?: string) => void;
  onProjectChange?: (project: WorkspaceProject) => void;
}

export default function ProjectWorkspacePage({
  initialProject = SAMPLE_WORKSPACE_PROJECT,
  userRole,
  onToggleRole,
  onBackToFeed,
  onNavigateMessages,
  onStartCall,
  onOpenStudentProfile,
  onOpenNgoProfile,
  onProjectChange,
}: ProjectWorkspacePageProps) {
  const [project, setProject] = useState<WorkspaceProject>(initialProject);
  const [activeTab, setActiveTab] = useState<WorkspaceTabId>('overview');
  const [taskError, setTaskError] = useState<string | null>(null);
  const [taskSuccess, setTaskSuccess] = useState<string | null>(null);
  const [isSyncingTask, setIsSyncingTask] = useState(false);

  useEffect(() => {
    setProject(initialProject);
    setActiveTab('overview');
  }, [initialProject.id]);

  const refreshWorkspace = async () => {
    try {
      const fresh = await workspaceService.fetchWorkspaceDetail(project.id);
      if (fresh) {
        setProject(fresh);
        onProjectChange?.(fresh);
      }
    } catch {
      // Keep current view if refresh fails
    }
  };

  const activityAuthor = (role: 'student' | 'ngo') => ({
    name: role === 'student' ? 'Alex Chen' : project.authorizedRepresentative || 'Pooja Sharma',
    role: role === 'student' ? 'Assigned Student Lead' : 'Authorized NGO Representative',
    avatar:
      role === 'student'
        ? 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?crop=entropy&cs=tinysrgb&fit=crop&w=120&h=120'
        : 'https://images.unsplash.com/photo-1582213782179-e0d53f98f2ca?crop=entropy&cs=tinysrgb&fit=crop&w=120&h=120',
  });

  const addActivity = (
    content: string,
    role: 'student' | 'ngo' = userRole,
    relatedTask?: string,
  ) => {
    const activity: WorkspaceUpdate = {
      id: `activity-${Date.now()}-${Math.random()}`,
      author: activityAuthor(role),
      timestamp: 'Just now',
      content,
      relatedTask,
    };
    setProject((prev) => ({ ...prev, updates: [activity, ...prev.updates] }));
  };

  // Task Handlers (backed by workspace-task-create & workspace-task-update Edge Functions)
  const handleAddTask = async (newTaskData: Omit<WorkspaceTask, 'id'>) => {
    if (isSyncingTask) return;
    setIsSyncingTask(true);
    setTaskError(null);
    setTaskSuccess(null);
    try {
      await workspaceService.createTask({
        workspaceId: project.id,
        title: newTaskData.title,
        description: newTaskData.description,
        assigneeId: newTaskData.assignedTo.id,
        deadline: newTaskData.deadline || null,
      });
      await refreshWorkspace();
      setTaskSuccess(`Created task "${newTaskData.title}".`);
    } catch (err) {
      setTaskError(err instanceof Error ? err.message : 'Unable to create task.');
    } finally {
      setIsSyncingTask(false);
    }
  };

  const handleUpdateTask = async (updatedTask: WorkspaceTask) => {
    if (isSyncingTask) return;
    setIsSyncingTask(true);
    setTaskError(null);
    setTaskSuccess(null);
    try {
      const existing = project.tasks.find((t) => t.id === updatedTask.id);
      const changes: Parameters<typeof workspaceService.updateTask>[1] = {};
      if (!existing || existing.title !== updatedTask.title) changes.title = updatedTask.title;
      if (!existing || existing.description !== updatedTask.description)
        changes.description = updatedTask.description;
      if (!existing || existing.assignedTo.id !== updatedTask.assignedTo.id)
        changes.assigneeId = updatedTask.assignedTo.id;
      if (!existing || existing.deadline !== updatedTask.deadline)
        changes.deadline = updatedTask.deadline || null;
      if (!existing || existing.status !== updatedTask.status) changes.status = updatedTask.status;
      if (!existing || existing.completionNotes !== updatedTask.completionNotes)
        changes.completionNote = updatedTask.completionNotes ?? null;

      await workspaceService.updateTask(updatedTask.id, changes);
      await refreshWorkspace();
      setTaskSuccess(`Updated task "${updatedTask.title}".`);
    } catch (err) {
      setTaskError(err instanceof Error ? err.message : 'Unable to update task.');
    } finally {
      setIsSyncingTask(false);
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    if (isSyncingTask) return;
    setIsSyncingTask(true);
    setTaskError(null);
    setTaskSuccess(null);
    try {
      const existing = project.tasks.find((t) => t.id === taskId);
      await workspaceService.deleteTask(taskId);
      await refreshWorkspace();
      setTaskSuccess(`Deleted task "${existing?.title ?? 'Task'}".`);
    } catch (err) {
      setTaskError(err instanceof Error ? err.message : 'Unable to delete task.');
    } finally {
      setIsSyncingTask(false);
    }
  };

  // File Handlers (backed by private 'workspace-files' bucket + workspace-file-finalize)
  const handleUploadFile = async (file: File, relatedTaskId?: string | null) => {
    await workspaceService.uploadWorkspaceFile({
      workspaceId: project.id,
      file,
      relatedTaskId: relatedTaskId || null,
    });
    await refreshWorkspace();
  };

  const handleDownloadFile = async (file: WorkspaceFile) => {
    if (!file.downloadUrl) {
      throw new Error('Missing storage path for this file.');
    }
    const signedUrl = await workspaceService.getWorkspaceFileSignedUrl(file.downloadUrl);
    window.open(signedUrl, '_blank', 'noopener,noreferrer');
  };

  // Team Handlers
  const handleAddTeamMember = (newMember: WorkspaceTeamMember) => {
    setProject((prev) => ({
      ...prev,
      team: [...prev.team, newMember],
      updates: [
        {
          id: `activity-member-${Date.now()}`,
          author: activityAuthor('ngo'),
          timestamp: 'Just now',
          content: `${newMember.name} was approved by the NGO and added to the active project team.`,
        },
        ...prev.updates,
      ],
    }));
  };

  const handleInvitationChange = async (invitation: WorkspaceTeamInvitation) => {
    setTaskError(null);
    setTaskSuccess(null);
    try {
      if (invitation.status === 'Approved') {
        await workspaceService.reviewInvitation(invitation.id, true);
        setTaskSuccess(`Approved invitation for ${invitation.student.name}.`);
      } else if (invitation.status === 'Rejected') {
        await workspaceService.reviewInvitation(invitation.id, false);
        setTaskSuccess(`Rejected invitation for ${invitation.student.name}.`);
      } else if (invitation.status === 'Accepted') {
        await workspaceService.respondInvitation(invitation.id, true);
        setTaskSuccess(`Accepted invitation.`);
      } else if (invitation.status === 'Declined') {
        await workspaceService.respondInvitation(invitation.id, false);
        setTaskSuccess(`Declined invitation.`);
      } else if (invitation.status === 'Pending') {
        await workspaceService.createInvitation({
          workspaceId: project.id,
          inviteeId: invitation.student.id,
          invitationMessage: invitation.message ?? null,
        });
        setTaskSuccess(`Sent collaboration invitation to ${invitation.student.name}.`);
      }
      await refreshWorkspace();
    } catch (err) {
      setTaskError(err instanceof Error ? err.message : 'Unable to update team invitation.');
    }
  };

  // Updates Handlers (backed by workspace-activity-create)
  const handlePostUpdate = async (input: { summary: string; relatedTaskId?: string | null }) => {
    await workspaceService.postManualUpdate({
      workspaceId: project.id,
      summary: input.summary,
      relatedTaskId: input.relatedTaskId,
    });
    await refreshWorkspace();
  };

  const handleDailyProgress = async (reportData: {
    completedWork: string;
    nextSteps: string;
    blockers?: string | null;
    relatedTaskId?: string | null;
    githubUrl?: string | null;
  }) => {
    await workspaceService.submitDailyProgress({
      workspaceId: project.id,
      completedWork: reportData.completedWork,
      nextSteps: reportData.nextSteps,
      blockers: reportData.blockers,
      relatedTaskId: reportData.relatedTaskId,
      githubUrl: reportData.githubUrl,
    });
    await refreshWorkspace();
  };

  const handleGithubConnect = () => {
    setTaskError(
      'GitHub OAuth integration is not configured in this local environment. Set GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET on the server to enable live repository sync.',
    );
  };

  const handleTabChange = (tab: WorkspaceTabId) => {
    if (tab === 'messages') {
      onNavigateMessages();
      return;
    }
    setActiveTab(tab);
  };

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#183047] flex flex-col justify-between selection:bg-[#EDD7AE] selection:text-[#14334A]">
      
      {/* 1. Project Workspace Top Header */}
      <WorkspaceHeader
        project={project}
        userRole={userRole}
        onToggleRole={onToggleRole}
        onBackToFeed={onBackToFeed}
        onOpenMessages={onNavigateMessages}
        onStartCall={onStartCall}
        onSubmitDailyProgress={() => setActiveTab('progress')}
      />

      {/* 2. Workspace Navigation Tabs (Overview, Tasks, Files, Team, Updates) */}
      <WorkspaceTabs
        activeTab={activeTab}
        onTabChange={handleTabChange}
        tasksCount={project.tasks.length}
        filesCount={project.files.length}
        teamCount={project.team.length}
        updatesCount={project.updates.length}
        progressCount={project.dailyProgress.length}
        githubCount={project.githubEvents.length}
      />

      {/* 3. Tab Views Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 pb-16">
        {taskError && (
          <div className="pt-4">
            <AlertBanner type="error" message={taskError} />
          </div>
        )}
        {taskSuccess && (
          <div className="pt-4">
            <AlertBanner type="success" message={taskSuccess} />
          </div>
        )}
        
        {/* OVERVIEW TAB */}
        {activeTab === 'overview' && (
          <WorkspaceOverviewTab
            project={project}
            onNavigateTab={handleTabChange}
            onOpenTaskDetails={(task) => {
              setActiveTab('tasks');
            }}
            onSelectMember={(memberId) => {
              const m = project.team.find((t) => t.id === memberId);
              if (m?.isNgoLead) {
                onOpenNgoProfile?.(m.name);
              } else {
                onOpenStudentProfile?.(m?.name);
              }
            }}
          />
        )}

        {activeTab === 'progress' && (
          <WorkspaceDailyProgressTab
            reports={project.dailyProgress}
            tasks={project.tasks}
            userRole={userRole}
            onSubmit={handleDailyProgress}
            onOpenMessages={onNavigateMessages}
          />
        )}

        {/* TASKS TAB (SIMPLE TASK LIST - MOST IMPORTANT FEATURE) */}
        {activeTab === 'tasks' && (
          <WorkspaceTasksTab
            tasks={project.tasks}
            teamMembers={project.team}
            userRole={userRole}
            onAddTask={handleAddTask}
            onUpdateTask={handleUpdateTask}
            onDeleteTask={handleDeleteTask}
          />
        )}

        {/* FILES & DELIVERABLES TAB */}
        {activeTab === 'files' && (
          <WorkspaceFilesTab
            files={project.files}
            tasks={project.tasks}
            userRole={userRole}
            onUploadFile={handleUploadFile}
            onDownloadFile={handleDownloadFile}
          />
        )}

        {/* TEAM TAB */}
        {activeTab === 'team' && (
          <WorkspaceTeamTab
            workspaceId={project.id}
            team={project.team}
            userRole={userRole}
            onOpenProfile={(member) => {
              if (member.isNgoLead) {
                onOpenNgoProfile?.(member.name);
              } else {
                onOpenStudentProfile?.(member.name);
              }
            }}
            onOpenChat={onNavigateMessages}
            onAddMember={handleAddTeamMember}
            invitations={project.teamInvitations}
            onInvitationChange={handleInvitationChange}
          />
        )}

        {activeTab === 'github' && (
          <WorkspaceGithubTab
            connected={project.githubConnected}
            repository={project.githubRepository}
            events={project.githubEvents}
            onConnect={handleGithubConnect}
          />
        )}

        {/* UPDATES TAB */}
        {activeTab === 'updates' && (
          <WorkspaceUpdatesTab
            updates={project.updates}
            tasks={project.tasks}
            teamMembers={project.team}
            userRole={userRole}
            onPostUpdate={handlePostUpdate}
          />
        )}

      </main>

      {/* Footer */}
      <footer className="py-6 text-center text-xs text-[#94A3B8] border-t border-[#E5E7EB] bg-white">
        © {new Date().getFullYear()} EduSolve. Private Project Workspace Architecture.
      </footer>
    </div>
  );
}
