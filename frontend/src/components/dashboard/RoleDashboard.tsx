import React, { useCallback, useEffect, useState } from 'react';
import {
  Briefcase,
  Building2,
  CheckCircle2,
  Compass,
  FileText,
  MessageSquare,
  Plus,
  RefreshCw,
  User,
} from "../ui/icons";
import Button from '../ui/Button';
import NotificationBell from '../ui/NotificationBell';
import { DeveloperDashboardPanel, OrganizationDashboardPanel } from './DashboardPanels';
import AlertBanner from "../ui/AlertBanner";
import { useAuth } from '../../contexts/AuthContext';
import { supabase } from '../../lib/supabase';
import { ApplicationSubmission, Project, WorkspaceProject } from '../../types';
import { applicationService } from '../../services/applicationService';
import { projectService } from '../../services/projectService';
import { workspaceService } from '../../services/workspaceService';
import { notificationService, NotificationRecord } from '../../services/notificationService';

export interface RoleDashboardProps {
  hideHeader?: boolean;
  role: 'student' | 'ngo';
  onExploreProjects: () => void;
  onOpenWorkspaces: () => void;
  onOpenWorkspace: (workspace: WorkspaceProject) => void;
  onOpenMessages: () => void;
  onOpenProfile: () => void;
  onPostProblem: () => void;
  onManageMyProjects?: () => void;
  onSelectProject: (project: Project) => void;
  onSignOut: () => void;
}

export default function RoleDashboard({
  hideHeader = false,
  role,
  onExploreProjects,
  onOpenWorkspaces,
  onOpenWorkspace,
  onOpenMessages,
  onOpenProfile,
  onPostProblem,
  onManageMyProjects,
  onSelectProject,
  onSignOut,
}: RoleDashboardProps) {
  const { user, displayName, organization } = useAuth();
  const isDeveloper = role === 'student';

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [applications, setApplications] = useState<ApplicationSubmission[]>([]);
  const [orgProjects, setOrgProjects] = useState<Project[]>([]);
  const [workspaces, setWorkspaces] = useState<WorkspaceProject[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);

  const loadDashboard = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [appsRes, wsRes, notifRes, orgProjRes] = await Promise.allSettled([
        isDeveloper
          ? user?.id
            ? applicationService.fetchStudentApplications(user.id)
            : Promise.resolve([] as ApplicationSubmission[])
          : organization?.id
            ? applicationService.fetchNgoApplications(organization.id)
            : Promise.resolve([] as ApplicationSubmission[]),
        workspaceService.fetchWorkspaces(),
        notificationService.fetchNotifications(),
        !isDeveloper && organization?.id
          ? projectService.fetchOrganizationProjects(organization.id)
          : Promise.resolve([] as Project[]),
      ]);

      if (appsRes.status === 'fulfilled') setApplications(appsRes.value);
      if (wsRes.status === 'fulfilled') setWorkspaces(wsRes.value);
      if (notifRes.status === 'fulfilled') setNotifications(notifRes.value);
      if (orgProjRes.status === 'fulfilled') setOrgProjects(orgProjRes.value);

      const failures = [appsRes, wsRes, notifRes, orgProjRes].filter(
        (r) => r.status === 'rejected',
      );
      if (failures.length === 4) {
        setError('Unable to load dashboard data. Please refresh and try again.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard.');
    } finally {
      setIsLoading(false);
    }
  }, [isDeveloper, organization?.id, user?.id]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    if (!user?.id) return;
    const channel = supabase
      .channel(`dashboard-workspaces:${user.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'project_members',
          filter: `user_id=eq.${user.id}`,
        },
        () => {
          void loadDashboard();
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [user?.id, loadDashboard]);

  const unreadNotifs = notifications.filter((n) => !n.read_at).length;
  const publishedProjects = orgProjects.filter((p) => p.status === 'published');
  const draftProjects = orgProjects.filter((p) => p.status === 'draft');
  const pendingApplications = applications.filter(
    (a) => a.status === 'Submitted' || a.status === 'Under Review',
  );

  const headerName = isDeveloper
    ? displayName || 'Professional'
    : organization?.display_name || displayName || 'Organization';

  const statusBadgeClass = (status?: string) => {
    switch (status) {
      case 'accepted':
      case 'published':
        return 'bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]';
      case 'under_review':
      case 'in_progress':
        return 'bg-[#FAF3E5] text-[#836527] border-[#EDD7AE]';
      case 'declined':
      case 'closed':
        return 'bg-[#FEF2F2] text-[#991B1B] border-[#FECACA]';
      default:
        return 'bg-[#F1F5F9] text-[#475569] border-[#E2E8F0]';
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#183047] flex flex-col">
      {/* Header */}
      {!hideHeader && (
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#E5E7EB]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#14334A] flex items-center justify-center shadow-xs">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                <circle cx="7" cy="8" r="3.5" fill="#EDD7AE" />
                <circle cx="17" cy="16" r="3.5" fill="#70A1A8" />
                <path d="M9.5 9.5L14.5 14.5" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
                <circle cx="12" cy="12" r="1.5" fill="#FFFFFF" />
              </svg>
            </div>
            <div>
              <span className="font-extrabold text-base sm:text-lg text-[#14334A] block leading-tight">
                EduSolve
              </span>
              <span className="text-[10px] font-semibold text-[#64748B] uppercase tracking-wider block">
                {isDeveloper ? 'Professional Dashboard' : 'Organization Dashboard'}
              </span>
            </div>
          </div>

          <nav className="hidden md:flex items-center gap-1.5">
            <button
              type="button"
              onClick={onExploreProjects}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold text-[#64748B] hover:text-[#14334A] hover:bg-[#FAF9F6] transition-colors cursor-pointer flex items-center gap-1.5"
            >
              <Compass size={14} />
              <span>Explore Projects</span>
            </button>
            <button
              type="button"
              onClick={onOpenWorkspaces}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold text-[#64748B] hover:text-[#14334A] hover:bg-[#FAF9F6] transition-colors cursor-pointer flex items-center gap-1.5"
            >
              <Briefcase size={14} />
              <span>Workspaces</span>
            </button>
            <button
              type="button"
              onClick={onOpenMessages}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold text-[#64748B] hover:text-[#14334A] hover:bg-[#FAF9F6] transition-colors cursor-pointer flex items-center gap-1.5"
            >
              <MessageSquare size={14} />
              <span>Messages</span>
            </button>
            <button
              type="button"
              onClick={onOpenProfile}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold text-[#64748B] hover:text-[#14334A] hover:bg-[#FAF9F6] transition-colors cursor-pointer flex items-center gap-1.5"
            >
              {isDeveloper ? <User size={14} /> : <Building2 size={14} />}
              <span>Profile</span>
            </button>
          </nav>

          <div className="flex items-center gap-2.5">
            {!isDeveloper && (
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={onPostProblem}
                leftIcon={<Plus size={14} />}
                className="hidden sm:inline-flex"
              >
                Post a Problem
              </Button>
            )}
            <NotificationBell />
            <Button
              type="button"
              variant="outline-subtle"
              size="sm"
              onClick={onSignOut}
            >
              Sign Out
            </Button>
          </div>
        </div>
      </header>
      )}

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {/* Welcome Header */}
        <section className="bg-white rounded-2xl border border-[#E5E7EB] p-6 shadow-2xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl sm:text-2xl font-extrabold text-[#14334A]">
                Welcome back, {headerName}
              </h1>
              {!isDeveloper && organization?.verification_status === 'verified' && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0]">
                  <CheckCircle2 size={12} />
                  Verified Organization
                </span>
              )}
            </div>
            <p className="text-xs sm:text-sm text-[#64748B]">
              {isDeveloper
                ? 'Track your applications, open active project workspaces, and discover new community challenges.'
                : 'Manage your organization’s problem briefs, review incoming professional applications, and track active workspaces.'}
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <Button
              type="button"
              variant="outline-subtle"
              size="sm"
              onClick={() => void loadDashboard()}
              leftIcon={<RefreshCw size={14} className={isLoading ? 'animate-spin' : ''} />}
              disabled={isLoading}
            >
              Refresh
            </Button>
            {isDeveloper ? (
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={onExploreProjects}
                leftIcon={<Compass size={14} />}
              >
                Explore Projects
              </Button>
            ) : (
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={onPostProblem}
                leftIcon={<Plus size={14} />}
              >
                Post a Problem
              </Button>
            )}
          </div>
        </section>

        {error && (
          <AlertBanner
            type="error"
            title="Dashboard Load Error"
            message={error}
            onDismiss={() => setError(null)}
          />
        )}

        {/* Real Metrics Row */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {isDeveloper ? (
            <>
              <div className="bg-white rounded-2xl border border-[#E5E7EB] p-4">
                <span className="text-[11px] font-semibold text-[#64748B] uppercase tracking-wider">
                  My Applications
                </span>
                <p className="text-2xl font-extrabold text-[#14334A] mt-1">
                  {isLoading ? '—' : applications.length}
                </p>
              </div>
              <div className="bg-white rounded-2xl border border-[#E5E7EB] p-4">
                <span className="text-[11px] font-semibold text-[#64748B] uppercase tracking-wider">
                  Under Review / Submitted
                </span>
                <p className="text-2xl font-extrabold text-[#836527] mt-1">
                  {isLoading ? '—' : pendingApplications.length}
                </p>
              </div>
              <div className="bg-white rounded-2xl border border-[#E5E7EB] p-4">
                <span className="text-[11px] font-semibold text-[#64748B] uppercase tracking-wider">
                  Active Workspaces
                </span>
                <p className="text-2xl font-extrabold text-[#15803D] mt-1">
                  {isLoading ? '—' : workspaces.length}
                </p>
              </div>
              <div className="bg-white rounded-2xl border border-[#E5E7EB] p-4">
                <span className="text-[11px] font-semibold text-[#64748B] uppercase tracking-wider">
                  Unread Notifications
                </span>
                <p className="text-2xl font-extrabold text-[#14334A] mt-1">
                  {isLoading ? '—' : unreadNotifs}
                </p>
              </div>
            </>
          ) : (
            <>
              <div className="bg-white rounded-2xl border border-[#E5E7EB] p-4">
                <span className="text-[11px] font-semibold text-[#64748B] uppercase tracking-wider">
                  Published Briefs
                </span>
                <p className="text-2xl font-extrabold text-[#15803D] mt-1">
                  {isLoading ? '—' : publishedProjects.length}
                </p>
              </div>
              <div className="bg-white rounded-2xl border border-[#E5E7EB] p-4">
                <span className="text-[11px] font-semibold text-[#64748B] uppercase tracking-wider">
                  Draft Briefs
                </span>
                <p className="text-2xl font-extrabold text-[#64748B] mt-1">
                  {isLoading ? '—' : draftProjects.length}
                </p>
              </div>
              <div className="bg-white rounded-2xl border border-[#E5E7EB] p-4">
                <span className="text-[11px] font-semibold text-[#64748B] uppercase tracking-wider">
                  Pending Applications
                </span>
                <p className="text-2xl font-extrabold text-[#836527] mt-1">
                  {isLoading ? '—' : pendingApplications.length}
                </p>
              </div>
              <div className="bg-white rounded-2xl border border-[#E5E7EB] p-4">
                <span className="text-[11px] font-semibold text-[#64748B] uppercase tracking-wider">
                  Active Workspaces
                </span>
                <p className="text-2xl font-extrabold text-[#14334A] mt-1">
                  {isLoading ? '—' : workspaces.length}
                </p>
              </div>
            </>
          )}
        </section>

        {/* Main 2-Column Content */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-6">
            {isDeveloper ? (
              <DeveloperDashboardPanel
                isLoading={isLoading}
                applications={applications}
                onExploreProjects={onExploreProjects}
              />
            ) : (
              <OrganizationDashboardPanel
                isLoading={isLoading}
                orgProjects={orgProjects}
                applications={applications}
                onManageMyProjects={onManageMyProjects}
                onPostProblem={onPostProblem}
                onSelectProject={onSelectProject}
                onExploreProjects={onExploreProjects}
              />
            )}
          </div>

          {/* Right Column (5 cols) */}
          <div className="lg:col-span-5 space-y-6">
            {/* Active Workspaces */}
            <section className="bg-white rounded-2xl border border-[#E5E7EB] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-[#14334A] flex items-center gap-2">
                  <Briefcase size={16} className="text-[#70A1A8]" />
                  <span>Active Workspaces</span>
                </h2>
                <button
                  type="button"
                  onClick={onOpenWorkspaces}
                  className="text-xs font-semibold text-[#14334A] hover:underline cursor-pointer"
                >
                  View All
                </button>
              </div>

              {isLoading ? (
                <p className="text-xs text-[#64748B]">Loading workspaces...</p>
              ) : workspaces.length === 0 ? (
                <p className="text-xs text-[#64748B]">
                  {isDeveloper
                    ? 'Once an organization assigns you to a project, your workspace will appear here.'
                    : 'Assign an accepted professional to a published brief to launch a project workspace.'}
                </p>
              ) : (
                <div className="space-y-3">
                  {workspaces.slice(0, 4).map((ws) => (
                    <div
                      key={ws.id}
                      className="p-3.5 rounded-xl border border-[#E5E7EB] bg-[#FAF9F6] flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-[#14334A] truncate">{ws.title}</h3>
                        <p className="text-xs text-[#64748B] truncate">{ws.organization}</p>
                      </div>
                      <Button
                        type="button"
                        variant="outline-subtle"
                        size="sm"
                        onClick={() => onOpenWorkspace(ws)}
                      >
                        Open
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Recent Notifications */}
            <section className="bg-white rounded-2xl border border-[#E5E7EB] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-[#14334A]">
                  Notifications ({unreadNotifs} unread)
                </h2>
                {unreadNotifs > 0 && (
                  <button
                    type="button"
                    onClick={async () => {
                      await notificationService.markAllAsRead().catch(() => {});
                      void loadDashboard();
                    }}
                    className="text-xs font-semibold text-[#14334A] hover:underline cursor-pointer"
                  >
                    Mark all read
                  </button>
                )}
              </div>

              {isLoading ? (
                <p className="text-xs text-[#64748B]">Loading notifications...</p>
              ) : notifications.length === 0 ? (
                <p className="text-xs text-[#64748B]">You have no notifications right now.</p>
              ) : (
                <div className="space-y-2.5">
                  {notifications.slice(0, 4).map((notif) => (
                    <div
                      key={notif.id}
                      className={`p-3 rounded-xl border text-xs ${
                        notif.read_at
                          ? 'border-[#E5E7EB] bg-white text-[#64748B]'
                          : 'border-[#70A1A8]/40 bg-[#EBF4F5]/40 text-[#14334A]'
                      }`}
                    >
                      <p className="font-bold">{notif.title}</p>
                      {notif.body && <p className="mt-0.5 leading-relaxed">{notif.body}</p>}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}
