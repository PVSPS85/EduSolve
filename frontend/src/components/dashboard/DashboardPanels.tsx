import React from 'react';
import { ApplicationSubmission, Project } from '../../types';
import Button from '../ui/Button';
import { FileText } from '../ui/icons';

function statusBadgeClass(status: string): string {
  switch (status) {
    case 'published':
    case 'accepted':
      return 'bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]';
    case 'under_review':
    case 'submitted':
    case 'in_progress':
      return 'bg-[#FAF3E5] text-[#836527] border-[#EDD7AE]';
    case 'declined':
    case 'closed':
    case 'withdrawn':
      return 'bg-[#FEF2F2] text-[#991B1B] border-[#FECACA]';
    default:
      return 'bg-[#F1F5F9] text-[#475569] border-[#E2E8F0]';
  }
}

export interface DeveloperDashboardPanelProps {
  isLoading: boolean;
  applications: ApplicationSubmission[];
  onExploreProjects: () => void;
}

export function DeveloperDashboardPanel({
  isLoading,
  applications,
  onExploreProjects,
}: DeveloperDashboardPanelProps) {
  return (
    <section className="bg-white rounded-2xl border border-[#E5E7EB] p-5 space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-bold text-[#14334A] flex items-center gap-2">
          <FileText size={16} className="text-[#70A1A8]" />
          <span>My Applications</span>
        </h2>
        <button
          type="button"
          onClick={onExploreProjects}
          className="text-xs font-semibold text-[#14334A] hover:underline cursor-pointer"
        >
          Browse Feed
        </button>
      </div>

      {isLoading ? (
        <p className="text-xs text-[#64748B]">Loading applications...</p>
      ) : applications.length === 0 ? (
        <div className="bg-[#FAF9F6] border border-[#E5E7EB] rounded-xl p-5 text-center space-y-2">
          <p className="text-xs text-[#64748B]">
            You have not submitted any project applications yet.
          </p>
          <Button type="button" variant="primary" size="sm" onClick={onExploreProjects}>
            Explore Open Projects
          </Button>
        </div>
      ) : (
        <div className="space-y-3">
          {applications.slice(0, 5).map((app) => (
            <div
              key={app.id}
              className="p-3.5 rounded-xl border border-[#E5E7EB] bg-[#FAF9F6] flex items-start justify-between gap-3"
            >
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-[#14334A] truncate">
                  {app.projectTitle}
                </h3>
                <p className="text-xs text-[#64748B] truncate">{app.organization}</p>
              </div>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border capitalize shrink-0 ${statusBadgeClass(
                  app.status,
                )}`}
              >
                {app.status.replace('_', ' ')}
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export interface OrganizationDashboardPanelProps {
  isLoading: boolean;
  orgProjects: Project[];
  applications: ApplicationSubmission[];
  onManageMyProjects?: () => void;
  onPostProblem: () => void;
  onSelectProject: (project: Project) => void;
  onExploreProjects: () => void;
}

export function OrganizationDashboardPanel({
  isLoading,
  orgProjects,
  applications,
  onManageMyProjects,
  onPostProblem,
  onSelectProject,
  onExploreProjects,
}: OrganizationDashboardPanelProps) {
  return (
    <>
      <section className="bg-white rounded-2xl border border-[#E5E7EB] p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-[#14334A] flex items-center gap-2">
            <FileText size={16} className="text-[#836527]" />
            <span>Organization Problem Briefs</span>
          </h2>
          <button
            type="button"
            onClick={onManageMyProjects || onPostProblem}
            className="text-xs font-semibold text-[#14334A] hover:underline cursor-pointer"
          >
            Manage All Briefs
          </button>
        </div>

        {isLoading ? (
          <p className="text-xs text-[#64748B]">Loading organization briefs...</p>
        ) : orgProjects.length === 0 ? (
          <div className="bg-[#FAF9F6] border border-[#E5E7EB] rounded-xl p-5 text-center space-y-2">
            <p className="text-xs text-[#64748B]">
              Your organization has not created any problem briefs yet.
            </p>
            <Button type="button" variant="primary" size="sm" onClick={onPostProblem}>
              Create First Brief
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            {orgProjects.slice(0, 6).map((proj) => (
              <div
                key={proj.id}
                className="p-3.5 rounded-xl border border-[#E5E7EB] bg-[#FAF9F6] flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-[#14334A] truncate">{proj.title}</h3>
                  <p className="text-xs text-[#64748B]">
                    {proj.category} · {proj.duration} · {proj.workMode}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border capitalize ${statusBadgeClass(
                      proj.status || 'draft',
                    )}`}
                  >
                    {(proj.status || 'draft').replace('_', ' ')}
                  </span>
                  <button
                    type="button"
                    onClick={() => onSelectProject(proj)}
                    className="text-xs font-semibold text-[#14334A] hover:underline cursor-pointer"
                  >
                    View
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="bg-white rounded-2xl border border-[#E5E7EB] p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-[#14334A]">
            Recent Professional Applications ({applications.length})
          </h2>
          <button
            type="button"
            onClick={onExploreProjects}
            className="text-xs font-semibold text-[#14334A] hover:underline cursor-pointer"
          >
            Review in Feed
          </button>
        </div>

        {applications.length === 0 ? (
          <p className="text-xs text-[#64748B]">
            No professional applications received yet.
          </p>
        ) : (
          <div className="space-y-2.5">
            {applications.slice(0, 4).map((app) => (
              <div
                key={app.id}
                className="p-3 rounded-xl border border-[#E5E7EB] bg-[#FAF9F6] flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#14334A] truncate">
                    {app.studentName || 'Professional Applicant'}
                  </p>
                  <p className="text-xs text-[#64748B] truncate">{app.projectTitle}</p>
                </div>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border capitalize shrink-0 ${statusBadgeClass(
                    app.status,
                  )}`}
                >
                  {app.status.replace('_', ' ')}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
