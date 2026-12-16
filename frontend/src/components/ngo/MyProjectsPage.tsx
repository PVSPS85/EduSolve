import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Project } from '../../types';
import { useAuth } from '../../contexts/AuthContext';
import { projectService } from '../../services/projectService';
import Button from '../ui/Button';
import Modal from '../ui/Modal';
import AlertBanner from "../ui/AlertBanner";
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  Edit,
  Eye,
  Plus,
  Search,
  Trash2,
  X,
} from "../ui/icons";

export interface MyProjectsPageProps {
  onBackToExplore: () => void;
  onPostProblem: () => void;
  onEditProject: (project: Project) => void;
  onViewProject: (project: Project) => void;
  onProjectsChanged?: () => void;
}

type StatusFilter = 'all' | 'draft' | 'published' | 'in_progress' | 'closed' | 'archived';

const STATUS_OPTIONS: { value: StatusFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'draft', label: 'Draft' },
  { value: 'published', label: 'Published' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'closed', label: 'Closed' },
  { value: 'archived', label: 'Archived' },
];

export default function MyProjectsPage({
  onBackToExplore,
  onPostProblem,
  onEditProject,
  onViewProject,
  onProjectsChanged,
}: MyProjectsPageProps) {
  const { organization } = useAuth();
  const orgId = organization?.id ?? null;
  const isVerified =
    organization?.verification_status === 'verified' && organization?.project_posting_enabled;

  const [projects, setProjects] = useState<Project[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Project | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const loadProjects = useCallback(async () => {
    if (!orgId) {
      setProjects([]);
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      const list = await projectService.fetchOrganizationProjects(orgId, true);
      setProjects(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load organization projects.');
    } finally {
      setIsLoading(false);
    }
  }, [orgId]);

  useEffect(() => {
    void loadProjects();
  }, [loadProjects]);

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return projects.filter((proj) => {
      const status = (proj.status || 'draft') as StatusFilter;
      if (statusFilter !== 'all' && status !== statusFilter) return false;
      if (q && !proj.title.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [projects, searchQuery, statusFilter]);

  const handlePublish = async (proj: Project) => {
    if (busyId) return;
    setBusyId(proj.id);
    setError(null);
    setSuccessMsg(null);
    try {
      await projectService.publishProject(proj.id);
      setSuccessMsg(`"${proj.title}" has been published.`);
      await loadProjects();
      onProjectsChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to publish project.');
    } finally {
      setBusyId(null);
    }
  };

  const handleClose = async (proj: Project) => {
    if (busyId) return;
    setBusyId(proj.id);
    setError(null);
    setSuccessMsg(null);
    try {
      await projectService.closeProject(proj.id);
      setSuccessMsg(`"${proj.title}" has been closed.`);
      await loadProjects();
      onProjectsChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to close project.');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || isDeleting) return;
    setIsDeleting(true);
    setDeleteError(null);
    try {
      await projectService.deleteProject(deleteTarget.id);
      const deletedTitle = deleteTarget.title;
      setDeleteTarget(null);
      setSuccessMsg(`"${deletedTitle}" has been deleted.`);
      await loadProjects();
      onProjectsChanged?.();
    } catch (err) {
      setDeleteError(
        err instanceof Error
          ? err.message
          : 'Unable to delete this project. If it has applications or a workspace, close it instead.',
      );
    } finally {
      setIsDeleting(false);
    }
  };

  const statusBadge = (status?: string) => {
    switch (status) {
      case 'published':
        return 'bg-[#DCFCE7] text-[#166534] border-[#BBF7D0]';
      case 'in_progress':
        return 'bg-[#FAF3E5] text-[#836527] border-[#EDD7AE]';
      case 'closed':
      case 'archived':
        return 'bg-[#F1F5F9] text-[#475569] border-[#E2E8F0]';
      default:
        return 'bg-[#EBF4F5] text-[#1E4663] border-[#70A1A8]/40';
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#183047] pb-20 text-left">
      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#14334A]">
              My Organization Projects
            </h1>
            <p className="text-xs sm:text-sm text-[#64748B] mt-1">
              Manage drafts, edit published problem statements, close active listings, or safely delete unused briefs.
            </p>
          </div>
          <span className="text-xs font-semibold text-[#64748B]">
            {filteredProjects.length} of {projects.length} projects
          </span>
        </div>

        {successMsg && (
          <AlertBanner
            type="success"
            title="Project Updated"
            message={successMsg}
            onDismiss={() => setSuccessMsg(null)}
          />
        )}

        {error && (
          <AlertBanner
            type="error"
            title="Project Management Error"
            message={error}
            onDismiss={() => setError(null)}
          />
        )}

        {/* Search & Status Filters */}
        <div className="bg-white rounded-2xl border border-[#E5E7EB] p-4 sm:p-5 space-y-4 shadow-2xs">
          <div className="relative">
            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#94A3B8] pointer-events-none">
              <Search size={16} />
            </span>
            <input
              type="text"
              placeholder="Search by project title..."
              aria-label="Search by project title"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-[#FAF9F6] text-xs sm:text-sm text-[#183047] placeholder-[#94A3B8] rounded-xl pl-10 pr-9 py-2.5 border border-[#E5E7EB] focus:border-[#70A1A8] focus:ring-2 focus:ring-[#70A1A8]/20 outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear title search"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-[#14334A] cursor-pointer"
              >
                <X size={14} />
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {STATUS_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setStatusFilter(opt.value)}
                className={`text-xs px-3 py-1.5 rounded-lg font-semibold border transition-colors cursor-pointer ${
                  statusFilter === opt.value
                    ? 'bg-[#14334A] text-white border-[#14334A]'
                    : 'bg-[#FAF9F6] text-[#64748B] border-[#E5E7EB] hover:border-[#C8B294] hover:text-[#14334A]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Projects List */}
        {isLoading ? (
          <div className="bg-white rounded-2xl border border-[#E5E7EB] p-10 text-center text-sm text-[#64748B]">
            Loading organization projects...
          </div>
        ) : filteredProjects.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#E5E7EB] p-10 text-center space-y-3">
            <p className="text-sm font-bold text-[#14334A]">
              {projects.length === 0
                ? 'No projects created yet'
                : 'No projects match your current search or status filter'}
            </p>
            <p className="text-xs text-[#64748B]">
              {projects.length === 0
                ? 'Create your first community problem brief to start collaborating with professionals.'
                : 'Try clearing your title search or selecting "All" statuses.'}
            </p>
            {projects.length === 0 ? (
              <Button type="button" variant="primary" size="sm" onClick={onPostProblem}>
                Post a Problem
              </Button>
            ) : (
              <Button
                type="button"
                variant="outline-subtle"
                size="sm"
                onClick={() => {
                  setSearchQuery('');
                  setStatusFilter('all');
                }}
              >
                Reset Filters
              </Button>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {filteredProjects.map((proj) => {
              const status = proj.status || 'draft';
              const canEdit = status !== 'completed' && status !== 'archived';
              const canDelete = status === 'draft' || status === 'published';
              const canClose = status === 'published' || status === 'in_progress';
              const canPublish = status === 'draft' && isVerified;

              return (
                <article
                  key={proj.id}
                  className="bg-white rounded-2xl border border-[#E5E7EB] p-5 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <h2 className="text-base font-extrabold text-[#14334A] truncate">
                        {proj.title}
                      </h2>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase border ${statusBadge(
                          status,
                        )}`}
                      >
                        {status.replace('_', ' ')}
                      </span>
                    </div>
                    <p className="text-xs text-[#475569] line-clamp-2">{proj.description}</p>
                    <p className="text-[11px] text-[#64748B]">
                      {proj.category} · {proj.duration} · {proj.workMode}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Button
                      type="button"
                      variant="outline-subtle"
                      size="sm"
                      onClick={() => onViewProject(proj)}
                      leftIcon={<Eye size={13} />}
                    >
                      View
                    </Button>

                    {canEdit && (
                      <Button
                        type="button"
                        variant="outline-subtle"
                        size="sm"
                        onClick={() => onEditProject(proj)}
                        leftIcon={<Edit size={13} />}
                      >
                        Edit
                      </Button>
                    )}

                    {canPublish && (
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        disabled={busyId === proj.id}
                        onClick={() => void handlePublish(proj)}
                        leftIcon={<CheckCircle2 size={13} />}
                      >
                        {busyId === proj.id ? 'Publishing...' : 'Publish'}
                      </Button>
                    )}

                    {canClose && (
                      <Button
                        type="button"
                        variant="outline-subtle"
                        size="sm"
                        disabled={busyId === proj.id}
                        onClick={() => void handleClose(proj)}
                      >
                        {busyId === proj.id ? 'Closing...' : 'Close'}
                      </Button>
                    )}

                    {canDelete && (
                      <Button
                        type="button"
                        variant="outline-subtle"
                        size="sm"
                        onClick={() => {
                          setDeleteError(null);
                          setDeleteTarget(proj);
                        }}
                        leftIcon={<Trash2 size={13} className="text-[#DC2626]" />}
                        className="text-[#DC2626] border-[#FECACA] hover:bg-[#FEF2F2]"
                      >
                        Delete
                      </Button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>

      {/* Safe Delete Confirmation Modal */}
      {deleteTarget && (
        <Modal
          isOpen={true}
          onClose={() => {
            if (!isDeleting) {
              setDeleteTarget(null);
              setDeleteError(null);
            }
          }}
          title="Delete Project Brief"
          description="Confirm permanent removal of this project brief."
          maxWidth="md"
        >
          <div className="space-y-4 text-left text-xs text-[#475569]">
            <p className="leading-relaxed">
              Are you sure you want to delete{' '}
              <strong className="text-[#14334A]">&ldquo;{deleteTarget.title}&rdquo;</strong>?
              This action cannot be undone. Projects with existing applications, workspaces, or
              reviews cannot be deleted and must be closed instead.
            </p>

            {deleteError && (
              <div className="p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] font-medium">
                {deleteError}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E5E7EB]">
              <Button
                type="button"
                variant="outline-subtle"
                size="sm"
                disabled={isDeleting}
                onClick={() => {
                  setDeleteTarget(null);
                  setDeleteError(null);
                }}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={isDeleting}
                onClick={() => void handleConfirmDelete()}
                className="bg-[#DC2626] hover:bg-[#B91C1C]"
              >
                {isDeleting ? 'Deleting...' : 'Confirm Delete'}
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
