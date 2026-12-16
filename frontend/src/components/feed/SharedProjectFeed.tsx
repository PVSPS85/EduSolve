import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { Project, ApplicationSubmission } from '../../types';
import { SAMPLE_PROJECTS } from '../../data/projects';
import { aiService, AiProjectRecommendationsResponse } from '../../services/aiService';
import { useAuth } from '../../contexts/AuthContext';
import FeedHeader from './FeedHeader';
import FeedPost from './FeedPost';
import FeedFilters from './FeedFilters';
import QuickApplyModal from './QuickApplyModal';
import ApplicationsModal from './ApplicationsModal';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import {
  Compass,
  Undo2,
  ShieldCheck,
  CheckCircle2,
  Sparkles,
  Info,
  Bookmark,
  Users,
  Building2,
  User,
} from "../ui/icons";

export interface SharedProjectFeedProps {
  userRole: 'student' | 'ngo';
  projects?: Project[];
  totalCount?: number;
  searchQuery?: string;
  onSearchChange?: (query: string) => void;
  isLoading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  hasMore?: boolean;
  isLoadingMore?: boolean;
  onLoadMore?: () => void;
  isAuthenticated: boolean;
  canPostProblems: boolean;
  onToggleRole: () => void;
  onRequireStudentSignIn: () => void;
  onNavigateHome: () => void;
  onSelectProject: (project: Project) => void;
  savedProjectIds: string[];
  onToggleSave: (projectId: string) => void;
  dismissedProjectIds?: string[];
  onDismissProject?: (projectId: string) => void;
  onUndoDismissProject?: (projectId: string) => void;
  applications: ApplicationSubmission[];
  applicationsLoading?: boolean;
  applicationsError?: string | null;
  onRefreshApplications?: () => void;
  onWorkspaceAssigned?: () => void;
  onApplicationSubmitted: (submission: ApplicationSubmission) => void;
  onNavigatePostProblem?: () => void;
  onNavigateMyProjects?: () => void;
  onNavigateStudentProfile?: () => void;
  onSelectNgoProfile?: (orgName: string, orgId?: string) => void;
  onNavigateMessages?: () => void;
  onNavigateWorkspaces?: () => void;
}

export default function SharedProjectFeed({
  userRole,
  projects = SAMPLE_PROJECTS,
  totalCount,
  searchQuery,
  onSearchChange,
  isLoading = false,
  error = null,
  onRetry,
  hasMore = false,
  isLoadingMore = false,
  onLoadMore,
  isAuthenticated,
  canPostProblems,
  onToggleRole,
  onRequireStudentSignIn,
  onNavigateHome,
  onSelectProject,
  savedProjectIds,
  onToggleSave,
  dismissedProjectIds,
  onDismissProject,
  onUndoDismissProject,
  applications,
  applicationsLoading = false,
  applicationsError = null,
  onRefreshApplications,
  onWorkspaceAssigned,
  onApplicationSubmitted,
  onNavigatePostProblem,
  onNavigateMyProjects,
  onNavigateStudentProfile,
  onSelectNgoProfile,
  onNavigateMessages,
  onNavigateWorkspaces,
}: SharedProjectFeedProps) {
  const [localSearchQuery, setLocalSearchQuery] = useState('');
  const effectiveSearchQuery = searchQuery ?? localSearchQuery;
  const handleSearchChange = (q: string) => {
    if (onSearchChange) {
      onSearchChange(q);
    } else {
      setLocalSearchQuery(q);
    }
  };

  // Modals state
  const [applyProject, setApplyProject] = useState<Project | null>(null);
  const [applicationsModalOpen, setApplicationsModalOpen] = useState(false);
  const [manageBriefProject, setManageBriefProject] = useState<Project | null>(null);

  // AI Project Recommendations state (for authenticated students)
  const [aiRecs, setAiRecs] = useState<AiProjectRecommendationsResponse | null>(null);
  const [aiRecsLoading, setAiRecsLoading] = useState(false);
  const [aiRecsError, setAiRecsError] = useState<string | null>(null);

  const { role: authRole, displayName, profile, organization, isLoading: authLoading } = useAuth();
  const isStudent = userRole === 'student';
  const developerLabel = [displayName || 'Professional', profile?.institution_name]
    .filter(Boolean)
    .join(' · ');
  const orgLabel = organization?.display_name || displayName || 'Community Organization';

  const loadRecommendations = useCallback(async () => {
    if (!isAuthenticated || !isStudent || authLoading || authRole !== 'student') return;
    setAiRecsLoading(true);
    setAiRecsError(null);
    try {
      const res = await aiService.getProjectRecommendations(5);
      setAiRecs(res);
    } catch (err) {
      setAiRecsError(
        err instanceof Error ? err.message : 'Unable to load AI recommendations.',
      );
    } finally {
      setAiRecsLoading(false);
    }
  }, [isAuthenticated, isStudent, authLoading, authRole]);

  useEffect(() => {
    if (isAuthenticated && isStudent && !authLoading && authRole === 'student') {
      void loadRecommendations();
    } else if (!authLoading && authRole !== 'student') {
      setAiRecs(null);
    }
  }, [isAuthenticated, isStudent, authLoading, authRole, loadRecommendations]);

  const displayedProjects = useMemo(() => {
    if (onSearchChange) {
      return projects;
    }
    const q = effectiveSearchQuery.trim().toLowerCase();
    if (!q) return projects;
    return projects.filter((p) => p.organization.toLowerCase().includes(q));
  }, [projects, effectiveSearchQuery, onSearchChange]);

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#183047] flex flex-col justify-between selection:bg-[#EDD7AE] selection:text-[#14334A]">
      
      {/* Feed App Shell Header */}
      <FeedHeader
        userRole={userRole}
        isAuthenticated={isAuthenticated}
        canPostProblems={canPostProblems}
        onToggleRole={onToggleRole}
        onNavigateHome={onNavigateHome}
        onOpenMessages={() => {
          if (!isAuthenticated) {
            onRequireStudentSignIn();
          } else if (onNavigateMessages) {
            onNavigateMessages();
          }
        }}
        onOpenApplications={() => {
          if (!isAuthenticated) {
            onRequireStudentSignIn();
          } else {
            setApplicationsModalOpen(true);
          }
        }}
        onOpenWorkspaces={() => onNavigateWorkspaces?.()}
        onOpenMyProjects={() => {
          if (onNavigateMyProjects) {
            onNavigateMyProjects();
          } else {
            handleSearchChange(organization?.display_name || '');
          }
        }}
        onOpenSaved={() => {}}
        onOpenProfile={() => {
          if (!isAuthenticated) {
            onRequireStudentSignIn();
          } else if (isStudent) {
            onNavigateStudentProfile?.();
          } else if (organization?.display_name) {
            onSelectNgoProfile?.(organization.display_name);
          }
        }}
        onPostProblem={() => {
          if (onNavigatePostProblem) {
            onNavigatePostProblem();
          }
        }}
        savedCount={savedProjectIds.length}
        applicationsCount={applications.length}
        isSavedFilterActive={false}
      />

      {/* Main Feed Content Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        
        {/* Role Notice Banner */}
        <div className="mb-6 p-3 sm:p-4 rounded-2xl bg-white border border-[#E5E7EB] shadow-2xs flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5">
            <div className={`w-8 h-8 rounded-xl flex items-center justify-center text-white shrink-0 ${isStudent ? 'bg-[#14334A]' : 'bg-[#836527]'}`}>
              {isStudent ? <User size={16} /> : <Building2 size={16} />}
            </div>
            <div>
              <span className="font-bold text-[#14334A] block">
                {!isAuthenticated
                  ? 'Browsing Public Community Projects'
                  : isStudent
                  ? `Signed in as ${developerLabel}`
                  : `Signed in as ${orgLabel}`}
              </span>
              <span className="text-[#64748B]">
                {!isAuthenticated
                  ? 'Explore approved public listings. Professional sign-in is required before submitting an application.'
                  : isStudent
                  ? 'Explore community problem briefs, save bookmarks, dismiss irrelevant challenges, and apply.'
                  : 'Manage your organization’s briefs, review applicants, and publish new problem briefs.'}
              </span>
            </div>
          </div>
        </div>

        {/* Desktop 2-Column Layout: Central Vertical Feed + Right Sidebar Filters */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          
          {/* Central Feed Column (8 cols on desktop, max-w-2xl centered) */}
          <div className="lg:col-span-8 space-y-6">
            {/* Project Briefs List */}
            {isLoading && displayedProjects.length === 0 ? (
              <div className="bg-white rounded-3xl border border-[#E5E7EB] p-12 text-center space-y-3 shadow-xs">
                <div className="w-8 h-8 border-2 border-[#14334A]/20 border-t-[#14334A] rounded-full animate-spin mx-auto" />
                <p className="text-sm text-[#64748B]">Loading community problem briefs...</p>
              </div>
            ) : error ? (
              <div className="bg-white rounded-3xl border border-[#FECACA] p-8 text-center space-y-3 shadow-xs">
                <p className="text-sm font-semibold text-[#B91C1C]">{error}</p>
                {onRetry && (
                  <Button variant="outline-subtle" size="sm" onClick={onRetry}>
                    Retry
                  </Button>
                )}
              </div>
            ) : displayedProjects.length > 0 ? (
              <div className="space-y-4">
                {displayedProjects.map((project) => (
                  <FeedPost
                    key={project.id}
                    project={project}
                    userRole={userRole}
                    onSelectProject={onSelectProject}
                    onSelectNgoProfile={(orgName) =>
                      onSelectNgoProfile?.(orgName, project.organizationId)
                    }
                  />
                ))}

                {hasMore && onLoadMore && (
                  <div className="flex justify-center pt-2">
                    <Button
                      variant="outline-subtle"
                      size="md"
                      onClick={onLoadMore}
                      disabled={isLoadingMore}
                      className="text-xs"
                    >
                      {isLoadingMore ? 'Loading more...' : 'Load More Projects'}
                    </Button>
                  </div>
                )}
              </div>
            ) : (
              /* Empty Search State */
              <div className="bg-white rounded-3xl border border-[#E5E7EB] p-10 text-center space-y-4 shadow-xs">
                <div className="w-14 h-14 rounded-2xl bg-[#FAF9F6] border border-[#E5E7EB] text-[#94A3B8] flex items-center justify-center mx-auto">
                  <Compass size={26} />
                </div>
                <h3 className="font-extrabold text-base sm:text-lg text-[#14334A]">
                  {effectiveSearchQuery.trim()
                    ? `No Projects Found for "${effectiveSearchQuery.trim()}"`
                    : 'No Published Projects Available'}
                </h3>
                <p className="text-xs sm:text-sm text-[#64748B] max-w-md mx-auto leading-relaxed">
                  {effectiveSearchQuery.trim()
                    ? 'Try a different organization name or clear your search to view all published problem briefs.'
                    : 'Check back soon as organizations publish new community problem briefs.'}
                </p>
                {effectiveSearchQuery.trim() && (
                  <Button variant="primary" size="sm" onClick={() => handleSearchChange('')} className="mt-2">
                    Clear Search
                  </Button>
                )}
              </div>
            )}

            {/* End of Feed Indicator */}
            {displayedProjects.length > 0 && !hasMore && (
              <div className="text-center py-4 text-xs text-[#94A3B8]">
                <span>Showing all {displayedProjects.length} matching community briefs.</span>
              </div>
            )}

          </div>

          {/* Right Sidebar Search & Recommendations (4 cols on desktop) */}
          <div className="lg:col-span-4 sticky top-24 space-y-6">
            <FeedFilters
              searchQuery={effectiveSearchQuery}
              onSearchChange={handleSearchChange}
              shownCount={displayedProjects.length}
              totalCount={totalCount ?? displayedProjects.length}
              isSearching={isLoading}
            />

            {/* AI Recommended Projects Card (Authenticated Developers) */}
            {isAuthenticated && isStudent && (
              <div className="bg-white rounded-2xl border border-[#EDD7AE] p-5 shadow-xs text-left space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Sparkles size={16} className="text-[#836527]" />
                    <h4 className="text-xs font-bold uppercase tracking-wider text-[#14334A]">
                      AI Recommended For You
                    </h4>
                  </div>
                  <button
                    type="button"
                    disabled={aiRecsLoading}
                    onClick={() => void loadRecommendations()}
                    className="text-[11px] font-semibold text-[#70A1A8] hover:underline cursor-pointer disabled:opacity-50"
                  >
                    {aiRecsLoading ? 'Loading...' : 'Refresh'}
                  </button>
                </div>

                {aiRecsLoading && !aiRecs ? (
                  <p className="text-xs text-[#64748B]">Matching your skills with active briefs...</p>
                ) : aiRecsError ? (
                  <div className="p-2.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-[11px] text-[#B91C1C]">
                    {aiRecsError}
                  </div>
                ) : aiRecs && aiRecs.recommendations.length > 0 ? (
                  <div className="space-y-2.5">
                    {aiRecs.recommendations.map((rec) => {
                      const matchedProject = projects.find((p) => p.id === rec.project_id);
                      return (
                        <div
                          key={rec.project_id}
                          className="p-3 rounded-xl bg-[#FAF9F6] border border-[#E5E7EB] space-y-1.5 text-xs"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => matchedProject && onSelectProject(matchedProject)}
                              className="font-bold text-[#14334A] hover:underline text-left cursor-pointer"
                            >
                              {matchedProject?.title ?? 'Recommended Project'}
                            </button>
                            <span className="text-[10px] font-bold text-[#166534] bg-[#F0FDF4] border border-[#BBF7D0] px-2 py-0.5 rounded-full shrink-0">
                              {Math.round(
                                rec.match_score <= 1 ? rec.match_score * 100 : rec.match_score,
                              )}
                              % Match
                            </span>
                          </div>
                          <p className="text-[11px] text-[#64748B] leading-snug">
                            {rec.match_explanation}
                          </p>
                          {rec.matching_skills.length > 0 && (
                            <div className="flex flex-wrap gap-1 pt-0.5">
                              {rec.matching_skills.slice(0, 3).map((sk) => (
                                <span
                                  key={sk}
                                  className="text-[10px] px-1.5 py-0.5 rounded bg-white border border-[#E5E7EB] text-[#14334A]"
                                >
                                  {sk}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                    <p className="text-[10px] text-[#94A3B8] leading-snug">{aiRecs.disclaimer}</p>
                  </div>
                ) : (
                  <p className="text-xs text-[#94A3B8]">
                    Add skills to your professional profile to receive personalized project matches.
                  </p>
                )}
              </div>
            )}

            {/* NGO Scoping & Quality Assurance Card */}
            <div className="bg-white rounded-2xl border border-[#E5E7EB] p-5 shadow-xs text-left space-y-3">
              <div className="flex items-center gap-2">
                <ShieldCheck size={16} className="text-[#70A1A8]" />
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#14334A]">
                  How EduSolve Curates Briefs
                </h4>
              </div>
              <p className="text-xs text-[#64748B] leading-relaxed">
                Every project shown is submitted by a registered non-profit and independently reviewed to verify that the time commitment is achievable for professionals without replacing paid labor.
              </p>
              <div className="pt-2 border-t border-[#F1F5F9] flex items-center justify-between text-[11px] text-[#836527]">
                <span className="font-semibold">Independent Verification</span>
                <span>Zero Professional Fees</span>
              </div>
            </div>

          </div>

        </div>

      </main>

      {/* Quick Application Modal */}
      <QuickApplyModal
        isOpen={applyProject !== null}
        onClose={() => setApplyProject(null)}
        project={applyProject}
        existingApplication={
          applyProject
            ? applications.find((a) => a.projectId === applyProject.id && a.rawStatus !== 'withdrawn') ?? null
            : null
        }
        onApplicationSubmitted={(submission) => {
          onApplicationSubmitted(submission);
        }}
        onOpenConversation={() => {
          setApplyProject(null);
          onNavigateMessages?.();
        }}
      />

      {/* Applications Modal (My Applications or Received) */}
      <ApplicationsModal
        isOpen={applicationsModalOpen}
        onClose={() => setApplicationsModalOpen(false)}
        applications={applications}
        isLoading={applicationsLoading}
        error={applicationsError}
        userRole={userRole}
        onApplicationUpdated={onRefreshApplications}
        onWorkspaceAssigned={onWorkspaceAssigned}
        onOpenConversation={() => {
          setApplicationsModalOpen(false);
          onNavigateMessages?.();
        }}
        onSelectStudentProfile={() => {
          setApplicationsModalOpen(false);
          onNavigateStudentProfile?.();
        }}
      />

      {/* Manage Own Brief (NGO action) */}
      {manageBriefProject && (
        <Modal
          isOpen={true}
          onClose={() => setManageBriefProject(null)}
          title="Manage Community Brief"
          description={`Brief administration for: ${manageBriefProject.title}`}
          maxWidth="md"
        >
          <div className="text-left -mt-1 space-y-4 text-xs text-[#64748B]">
            <div className="bg-[#FAF9F6] p-4 rounded-xl border border-[#E5E7EB] space-y-2">
              <div className="flex justify-between">
                <span>Active Status:</span>
                <span className="text-[#16A34A] font-bold">Published & Accepting Applicants</span>
              </div>
              <div className="flex justify-between">
                <span>Applications Received:</span>
                <span className="text-[#14334A] font-bold">2 Professional Inquiries</span>
              </div>
              <div className="flex justify-between">
                <span>Sprint Cohort:</span>
                <span className="text-[#14334A] font-bold">Sprint Alpha (4 Weeks)</span>
              </div>
            </div>
            <p>
              Brief status and cohort timeline are active. Milestone deliverables and applicant selection can be reviewed directly in your project workspace.
            </p>
            <div className="flex justify-end gap-2 pt-2 border-t border-[#E5E7EB]">
              <Button variant="primary" size="sm" onClick={() => setManageBriefProject(null)}>
                Done
              </Button>
            </div>
          </div>
        </Modal>
      )}

    </div>
  );
}
