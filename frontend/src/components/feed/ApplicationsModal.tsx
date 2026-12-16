import React, { useMemo, useState } from 'react';
import { ApplicationSubmission } from '../../types';
import { applicationService } from '../../services/applicationService';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import AlertBanner from '../ui/AlertBanner';
import {
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  FileText,
  MessageSquare,
  User,
} from '../ui/icons';

export interface ApplicationsModalProps {
  isOpen: boolean;
  onClose: () => void;
  applications: ApplicationSubmission[];
  isLoading?: boolean;
  error?: string | null;
  userRole: 'student' | 'ngo';
  onOpenConversation: (submission: ApplicationSubmission) => void;
  onSelectStudentProfile?: (studentName: string) => void;
  onApplicationUpdated?: () => void;
  onWorkspaceAssigned?: (result: {
    workspaceId: string;
    projectId: string;
    studentId: string;
  }) => void;
}

function computeSkillMatch(app: ApplicationSubmission) {
  const required = app.projectRequiredSkills ?? [];
  const profileSkills = app.studentSkills ?? [];
  const profileMap = new Map(
    profileSkills.map((s) => [s.name.trim().toLowerCase(), s]),
  );
  const selectedSet = new Set(
    (app.selectedSkills ?? []).map((s) => s.trim().toLowerCase()),
  );

  const matched: Array<{ name: string; proficiency: string | null }> = [];
  const missing: string[] = [];

  for (const req of required) {
    const key = req.trim().toLowerCase();
    const fromProfile = profileMap.get(key);
    if (fromProfile) {
      matched.push({ name: req, proficiency: fromProfile.proficiency });
    } else if (selectedSet.has(key)) {
      matched.push({ name: req, proficiency: null });
    } else {
      missing.push(req);
    }
  }

  const requiredKeys = new Set(required.map((r) => r.trim().toLowerCase()));
  const additional = profileSkills.filter(
    (s) => !requiredKeys.has(s.name.trim().toLowerCase()),
  );

  const portfolioEvidence = (app.studentPortfolioItems ?? []).filter((item) => {
    const techSet = new Set((item.technologies ?? []).map((t) => t.trim().toLowerCase()));
    const text = `${item.title} ${item.description ?? ''}`.toLowerCase();
    return required.some(
      (r) => techSet.has(r.trim().toLowerCase()) || text.includes(r.trim().toLowerCase()),
    );
  });

  const hasEnoughInfo = required.length > 0 && (profileSkills.length > 0 || selectedSet.size > 0);

  return {
    matched,
    missing,
    additional,
    portfolioEvidence,
    hasEnoughInfo,
    requiredCount: required.length,
  };
}

export default function ApplicationsModal({
  isOpen,
  onClose,
  applications,
  isLoading = false,
  error = null,
  userRole,
  onOpenConversation,
  onSelectStudentProfile,
  onApplicationUpdated,
  onWorkspaceAssigned,
}: ApplicationsModalProps) {
  const isStudent = userRole === 'student';
  const [busyAppId, setBusyAppId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [reviewingAppId, setReviewingAppId] = useState<string | null>(null);
  const [noteInput, setNoteInput] = useState('');
  const [activeNoteMode, setActiveNoteMode] = useState<'request_info' | 'decline' | null>(null);
  const [confirmAssignAppId, setConfirmAssignAppId] = useState<string | null>(null);

  const reviewingApp = useMemo(
    () => applications.find((a) => a.id === reviewingAppId) ?? null,
    [applications, reviewingAppId],
  );

  const skillMatch = useMemo(
    () => (reviewingApp ? computeSkillMatch(reviewingApp) : null),
    [reviewingApp],
  );

  const handleDecision = async (
    app: ApplicationSubmission,
    decision: 'under_review' | 'accepted' | 'declined',
    options?: { note?: string; requestInfo?: boolean },
  ) => {
    if (busyAppId) return;
    setBusyAppId(app.id);
    setActionError(null);
    setActionSuccess(null);
    try {
      await applicationService.decideApplication(
        app.id,
        decision,
        options?.note,
        options?.requestInfo,
      );
      if (options?.requestInfo) {
        setActionSuccess(`Requested additional information from ${app.studentName}.`);
      } else if (decision === 'under_review') {
        setActionSuccess(`Shortlisted ${app.studentName} for ${app.projectTitle}.`);
      } else if (decision === 'accepted') {
        setActionSuccess(
          `Approved ${app.studentName}'s application. You can now assign them to the project workspace.`,
        );
      } else {
        setActionSuccess(`Declined ${app.studentName}'s application.`);
      }
      setActiveNoteMode(null);
      setNoteInput('');
      onApplicationUpdated?.();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update application status.');
    } finally {
      setBusyAppId(null);
    }
  };

  const handleAssign = async (app: ApplicationSubmission) => {
    if (busyAppId || !app.studentId) return;
    if (app.rawStatus !== 'accepted') {
      setActionError('Please approve this application before assigning the Professional.');
      return;
    }
    if (app.projectStatus && app.projectStatus !== 'published') {
      setActionError('This project is already assigned or not open for assignment.');
      return;
    }
    setBusyAppId(app.id);
    setActionError(null);
    setActionSuccess(null);
    try {
      const result = await applicationService.assignProjectToStudent({
        projectId: app.projectId,
        studentId: app.studentId,
      });
      setConfirmAssignAppId(null);
      setActionSuccess(
        `Assigned ${app.studentName} to ${app.projectTitle}. Private workspace is ready.`,
      );
      onApplicationUpdated?.();
      onWorkspaceAssigned?.({
        workspaceId: result.workspaceId,
        projectId: app.projectId,
        studentId: app.studentId,
      });
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to assign Professional to project.',
      );
    } finally {
      setBusyAppId(null);
    }
  };

  const statusLabel = (app: ApplicationSubmission) => {
    if (app.rawStatus === 'accepted') return 'Approved';
    if (app.rawStatus === 'under_review') return 'Shortlisted';
    return app.status;
  };

  const statusBadgeClass = (app: ApplicationSubmission) => {
    switch (app.rawStatus) {
      case 'accepted':
        return 'text-[#166534] bg-[#F0FDF4] border-[#BBF7D0]';
      case 'declined':
      case 'withdrawn':
        return 'text-[#991B1B] bg-[#FEF2F2] border-[#FECACA]';
      case 'under_review':
        return 'text-[#1E4663] bg-[#EBF4F5] border-[#70A1A8]/40';
      default:
        return 'text-[#836527] bg-[#FAF3E5] border-[#EDD7AE]';
    }
  };

  const renderAvatar = (app: ApplicationSubmission, size = 'w-10 h-10') => {
    if (app.studentAvatar) {
      return (
        <img
          src={app.studentAvatar}
          alt={app.studentName}
          className={`${size} rounded-xl object-cover border border-[#E5E7EB] shrink-0`}
        />
      );
    }
    const initials = app.studentName
      .split(' ')
      .map((p) => p[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();
    return (
      <div
        className={`${size} rounded-xl bg-[#EBF4F5] border border-[#70A1A8]/30 text-[#14334A] font-bold text-xs flex items-center justify-center shrink-0`}
      >
        {initials || <User size={16} />}
      </div>
    );
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => {
        setReviewingAppId(null);
        setActiveNoteMode(null);
        setConfirmAssignAppId(null);
        onClose();
      }}
      title={
        isStudent
          ? 'My Submitted Applications'
          : reviewingApp
            ? `Review Application · ${reviewingApp.studentName}`
            : 'Applications Received'
      }
      description={
        isStudent
          ? 'Track your applications and connect directly with NPO coordinators.'
          : reviewingApp
            ? `${reviewingApp.projectTitle} · Submitted ${reviewingApp.submittedAt}`
            : 'Evaluate candidate skills, portfolios, and readiness before approving and assigning.'
      }
      maxWidth={reviewingApp ? '2xl' : 'lg'}
    >
      <div className="text-left -mt-1 space-y-4">
        {(error || actionError) && (
          <AlertBanner type="error" message={actionError || error || ''} />
        )}
        {actionSuccess && <AlertBanner type="success" message={actionSuccess} />}

        {isLoading ? (
          <div className="p-8 text-center bg-[#FAF9F6] rounded-2xl border border-[#E5E7EB] text-xs text-[#64748B]">
            Loading applications...
          </div>
        ) : applications.length === 0 ? (
          <div className="p-8 text-center bg-[#FAF9F6] rounded-2xl border border-[#E5E7EB] space-y-3">
            <div className="w-12 h-12 rounded-xl bg-white border border-[#E5E7EB] flex items-center justify-center text-[#94A3B8] mx-auto">
              <FileText size={22} />
            </div>
            <h4 className="font-bold text-sm text-[#14334A]">No Applications Recorded Yet</h4>
            <p className="text-xs text-[#64748B] max-w-sm mx-auto leading-relaxed">
              {isStudent
                ? 'Browse the project feed and click "I\'m Interested" to submit your first application.'
                : 'As Professionals discover your community brief, their applications will appear here.'}
            </p>
          </div>
        ) : !isStudent && reviewingApp && skillMatch ? (
          /* ================= STRUCTURED CANDIDATE EVALUATION VIEW ================= */
          <div className="space-y-5 max-h-[70vh] overflow-y-auto pr-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setReviewingAppId(null);
                  setActiveNoteMode(null);
                  setConfirmAssignAppId(null);
                }}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#526575] hover:text-[#14334A] cursor-pointer"
              >
                <ArrowLeft size={14} />
                <span>Back to Applications</span>
              </button>

              <div className="flex items-center gap-2">
                <span
                  className={`text-[11px] font-bold px-2.5 py-1 rounded-full border ${statusBadgeClass(reviewingApp)}`}
                >
                  {statusLabel(reviewingApp)}
                </span>
                {reviewingApp.projectStatus === 'in_progress' && (
                  <span className="text-[11px] font-bold px-2.5 py-1 rounded-full border bg-[#14334A] text-white border-[#14334A]">
                    Workspace Assigned
                  </span>
                )}
              </div>
            </div>

            {/* Candidate Header */}
            <div className="bg-[#FAF9F6] rounded-2xl border border-[#E5E7EB] p-4 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  {renderAvatar(reviewingApp, 'w-12 h-12')}
                  <div>
                    <h4 className="font-extrabold text-base text-[#14334A]">
                      {reviewingApp.studentName}
                    </h4>
                    <p className="text-xs font-medium text-[#526575]">
                      {reviewingApp.studentHeadline ||
                        reviewingApp.studentAffiliation ||
                        'Not provided'}
                    </p>
                    <p className="text-[11px] text-[#64748B] mt-1">
                      Availability:{' '}
                      <strong className="text-[#14334A]">
                        {reviewingApp.studentAvailability || 'Not provided'}
                      </strong>
                      {reviewingApp.studentHoursPerWeek
                        ? ` · ${reviewingApp.studentHoursPerWeek} hrs/week`
                        : ''}
                      {reviewingApp.studentWorkMode ? ` · ${reviewingApp.studentWorkMode}` : ''}
                      {reviewingApp.studentLocation ? ` · ${reviewingApp.studentLocation}` : ''}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {onSelectStudentProfile && (
                    <Button
                      variant="outline-subtle"
                      size="sm"
                      onClick={() => {
                        onClose();
                        onSelectStudentProfile(reviewingApp.studentName);
                      }}
                      className="text-xs"
                    >
                      Full Profile
                    </Button>
                  )}
                  {reviewingApp.portfolioLink && (
                    <a
                      href={reviewingApp.portfolioLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E5E7EB] bg-white text-xs font-semibold text-[#14334A] hover:border-[#70A1A8]"
                    >
                      <span>Portfolio</span>
                      <ExternalLink size={12} />
                    </a>
                  )}
                  {reviewingApp.studentGithubUrl && (
                    <a
                      href={reviewingApp.studentGithubUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E5E7EB] bg-white text-xs font-semibold text-[#14334A] hover:border-[#70A1A8]"
                    >
                      <span>GitHub</span>
                      <ExternalLink size={12} />
                    </a>
                  )}
                </div>
              </div>

              <div className="text-xs text-[#4A6278] leading-relaxed border-t border-[#E5E7EB] pt-3">
                <span className="font-bold text-[#14334A] block mb-1">Biography</span>
                {reviewingApp.studentBio || 'Not provided'}
              </div>
            </div>

            {/* Project-Specific Skill Matching */}
            <div className="bg-white rounded-2xl border border-[#E5E7EB] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h5 className="font-bold text-xs uppercase tracking-wider text-[#14334A]">
                  Project-Specific Skill Match
                </h5>
                <span className="text-xs font-semibold text-[#1E4663] bg-[#EBF4F5] px-2.5 py-0.5 rounded-full">
                  {skillMatch.hasEnoughInfo
                    ? `${skillMatch.matched.length} of ${skillMatch.requiredCount} required skills matched`
                    : 'Insufficient information'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-[#F0FDF4]/60 border border-[#BBF7D0]">
                  <span className="font-bold text-[#166534] block mb-1.5">
                    Matching Required Skills
                  </span>
                  {skillMatch.matched.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {skillMatch.matched.map((m) => (
                        <span
                          key={m.name}
                          className="px-2 py-0.5 rounded-md bg-white border border-[#BBF7D0] text-[#166534] font-semibold"
                        >
                          {m.name}
                          {m.proficiency ? ` (${m.proficiency})` : ''}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <span className="text-[#64748B]">None matched from profile</span>
                  )}
                </div>

                <div className="p-3 rounded-xl bg-[#FAF3E5]/60 border border-[#EDD7AE]">
                  <span className="font-bold text-[#836527] block mb-1.5">
                    Missing / Unverified Required Skills
                  </span>
                  {skillMatch.missing.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {skillMatch.missing.map((m) => (
                        <span
                          key={m}
                          className="px-2 py-0.5 rounded-md bg-white border border-[#EDD7AE] text-[#836527] font-semibold"
                        >
                          {m}
                        </span>
                      ))}
                    </div>
                  ) : skillMatch.requiredCount > 0 ? (
                    <span className="text-[#166534] font-medium">
                      All required skills covered
                    </span>
                  ) : (
                    <span className="text-[#64748B]">No required skills listed on project</span>
                  )}
                </div>
              </div>

              <div className="text-xs">
                <span className="font-bold text-[#14334A] block mb-1">
                  Additional Profile Skills
                </span>
                {skillMatch.additional.length > 0 ? (
                  <div className="flex flex-wrap gap-1">
                    {skillMatch.additional.slice(0, 18).map((s) => (
                      <span
                        key={s.name}
                        className="text-[11px] px-2 py-0.5 rounded-md bg-[#FAF9F6] border border-[#E5E7EB] text-[#183047]"
                      >
                        {s.name}
                        {s.proficiency ? ` · ${s.proficiency}` : ''}
                      </span>
                    ))}
                    {skillMatch.additional.length > 18 && (
                      <span className="text-[11px] text-[#64748B] px-1">
                        +{skillMatch.additional.length - 18} more
                      </span>
                    )}
                  </div>
                ) : (
                  <span className="text-[#64748B]">Not provided</span>
                )}
              </div>

              <div className="text-xs">
                <span className="font-bold text-[#14334A] block mb-1">
                  Portfolio Evidence for Required Skills
                </span>
                {skillMatch.portfolioEvidence.length > 0 ? (
                  <ul className="space-y-1 text-[#4A6278]">
                    {skillMatch.portfolioEvidence.map((item) => (
                      <li key={item.id} className="flex items-center justify-between gap-2">
                        <span>
                          • <strong>{item.title}</strong> ({item.technologies.join(', ')})
                        </span>
                        <a
                          href={item.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[#1E4663] underline shrink-0"
                        >
                          View
                        </a>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <span className="text-[#64748B]">Insufficient information</span>
                )}
              </div>
            </div>

            {/* Motivation */}
            <div className="bg-white rounded-2xl border border-[#E5E7EB] p-4 space-y-1.5">
              <h5 className="font-bold text-xs uppercase tracking-wider text-[#14334A]">
                Application Motivation &amp; Introduction
              </h5>
              <p className="text-xs text-[#183047] leading-relaxed whitespace-pre-wrap">
                {reviewingApp.introMessage || 'Not provided'}
              </p>
            </div>

            {/* Portfolio, Experience, Education */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="bg-white rounded-2xl border border-[#E5E7EB] p-4 space-y-2">
                <h5 className="font-bold text-xs uppercase tracking-wider text-[#14334A]">
                  Portfolio &amp; Previous Projects
                </h5>
                {reviewingApp.studentPortfolioItems &&
                reviewingApp.studentPortfolioItems.length > 0 ? (
                  <div className="space-y-2.5">
                    {reviewingApp.studentPortfolioItems.map((item) => (
                      <div key={item.id} className="text-xs border-b border-[#F1F5F9] pb-2 last:border-0 last:pb-0">
                        <div className="flex items-center justify-between gap-2">
                          <strong className="text-[#14334A]">{item.title}</strong>
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[#1E4663] hover:underline shrink-0"
                          >
                            Link
                          </a>
                        </div>
                        {item.description && (
                          <p className="text-[#64748B] mt-0.5">{item.description}</p>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[#64748B]">Not provided</p>
                )}
              </div>

              <div className="bg-white rounded-2xl border border-[#E5E7EB] p-4 space-y-2">
                <h5 className="font-bold text-xs uppercase tracking-wider text-[#14334A]">
                  Experience &amp; Education
                </h5>
                <div className="text-xs text-[#4A6278]">
                  <span className="font-semibold text-[#14334A]">Education / Qualification: </span>
                  {reviewingApp.studentDegree || 'Not provided'}
                </div>
                {reviewingApp.studentExperiences &&
                reviewingApp.studentExperiences.length > 0 ? (
                  <div className="space-y-1.5 pt-1">
                    {reviewingApp.studentExperiences.map((exp) => (
                      <div key={exp.id} className="text-xs">
                        <strong className="text-[#14334A]">{exp.title}</strong>
                        {exp.organization ? ` · ${exp.organization}` : ''}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[#64748B]">Work experience: Not provided</p>
                )}
                {reviewingApp.studentCertifications &&
                  reviewingApp.studentCertifications.length > 0 && (
                    <div className="text-xs pt-1">
                      <span className="font-semibold text-[#14334A]">Certifications: </span>
                      {reviewingApp.studentCertifications.map((c) => c.name).join(', ')}
                    </div>
                  )}
              </div>
            </div>

            {/* Optional Note Input for Request Info or Decline */}
            {activeNoteMode && (
              <div className="bg-[#FAF9F6] rounded-2xl border border-[#E5E7EB] p-4 space-y-2">
                <label className="text-xs font-bold text-[#14334A] block">
                  {activeNoteMode === 'request_info'
                    ? 'Message / Questions for Applicant'
                    : 'Optional Rejection Reason'}
                </label>
                <textarea
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  rows={2}
                  placeholder={
                    activeNoteMode === 'request_info'
                      ? 'Ask about availability, past projects, or technical approach...'
                      : 'Optional feedback for the applicant...'
                  }
                  className="w-full rounded-xl border border-[#E5E7EB] bg-white p-2.5 text-xs text-[#183047] focus:outline-none focus:border-[#70A1A8]"
                />
                <div className="flex justify-end gap-2">
                  <Button
                    variant="outline-subtle"
                    size="sm"
                    onClick={() => {
                      setActiveNoteMode(null);
                      setNoteInput('');
                    }}
                    className="text-xs"
                  >
                    Cancel
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={busyAppId === reviewingApp.id}
                    onClick={() =>
                      void handleDecision(
                        reviewingApp,
                        activeNoteMode === 'request_info' ? 'under_review' : 'declined',
                        {
                          note: noteInput.trim() || undefined,
                          requestInfo: activeNoteMode === 'request_info',
                        },
                      )
                    }
                    className="text-xs"
                  >
                    {activeNoteMode === 'request_info' ? 'Send Request' : 'Confirm Reject'}
                  </Button>
                </div>
              </div>
            )}

            {/* Final Assignment Confirmation Safeguard */}
            {confirmAssignAppId === reviewingApp.id && (
              <div className="bg-[#EBF4F5] rounded-2xl border border-[#70A1A8] p-4 space-y-3">
                <div className="flex items-start gap-2">
                  <CheckCircle2 size={16} className="text-[#14334A] mt-0.5 shrink-0" />
                  <div className="text-xs text-[#14334A] space-y-1">
                    <p className="font-bold">Confirm Project Assignment</p>
                    <p>
                      Assign <strong>{reviewingApp.studentName}</strong> to{' '}
                      <strong>{reviewingApp.projectTitle}</strong>. This creates the private project
                      workspace and closes the project to other applicants.
                    </p>
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <Button
                    variant="outline-subtle"
                    size="sm"
                    onClick={() => setConfirmAssignAppId(null)}
                    className="text-xs"
                  >
                    Cancel
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={busyAppId === reviewingApp.id}
                    onClick={() => void handleAssign(reviewingApp)}
                    className="text-xs"
                  >
                    {busyAppId === reviewingApp.id ? 'Assigning...' : 'Confirm Assignment'}
                  </Button>
                </div>
              </div>
            )}

            {/* Selection Workflow Action Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#E5E7EB]">
              <div className="flex flex-wrap gap-2">
                {reviewingApp.rawStatus !== 'declined' &&
                  reviewingApp.rawStatus !== 'withdrawn' &&
                  reviewingApp.projectStatus !== 'in_progress' && (
                    <>
                      {reviewingApp.rawStatus === 'submitted' && (
                        <Button
                          variant="outline-subtle"
                          size="sm"
                          disabled={busyAppId === reviewingApp.id}
                          onClick={() => void handleDecision(reviewingApp, 'under_review')}
                          className="text-xs"
                        >
                          Shortlist
                        </Button>
                      )}
                      <Button
                        variant="outline-subtle"
                        size="sm"
                        disabled={busyAppId === reviewingApp.id}
                        onClick={() => {
                          setActiveNoteMode('request_info');
                          setConfirmAssignAppId(null);
                        }}
                        className="text-xs"
                      >
                        Request Info
                      </Button>
                      <Button
                        variant="outline-subtle"
                        size="sm"
                        disabled={busyAppId === reviewingApp.id}
                        onClick={() => {
                          setActiveNoteMode('decline');
                          setConfirmAssignAppId(null);
                        }}
                        className="text-xs text-[#B91C1C]"
                      >
                        Reject
                      </Button>
                      {reviewingApp.rawStatus !== 'accepted' && (
                        <Button
                          variant="primary"
                          size="sm"
                          disabled={busyAppId === reviewingApp.id}
                          onClick={() => void handleDecision(reviewingApp, 'accepted')}
                          className="text-xs"
                        >
                          Approve Application
                        </Button>
                      )}
                    </>
                  )}
              </div>

              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline-subtle"
                  size="sm"
                  onClick={() => {
                    onClose();
                    onOpenConversation(reviewingApp);
                  }}
                  leftIcon={<MessageSquare size={13} />}
                  className="text-xs"
                >
                  Open Discussion
                </Button>

                {reviewingApp.rawStatus === 'accepted' &&
                  reviewingApp.projectStatus === 'published' &&
                  reviewingApp.studentId && (
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={busyAppId === reviewingApp.id}
                      onClick={() => setConfirmAssignAppId(reviewingApp.id)}
                      className="text-xs"
                    >
                      Assign Professional
                    </Button>
                  )}
              </div>
            </div>
          </div>
        ) : (
          /* ================= APPLICATIONS LIST VIEW ================= */
          <div className="space-y-3 max-h-[440px] overflow-y-auto pr-1">
            {applications.map((app) => {
              const match = !isStudent ? computeSkillMatch(app) : null;
              return (
                <div
                  key={app.id}
                  className="bg-white rounded-2xl border border-[#E5E7EB] p-4 shadow-xs space-y-3 hover:border-[#70A1A8] transition-colors"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      {!isStudent && renderAvatar(app)}
                      <div className="min-w-0">
                        <h4 className="font-bold text-sm text-[#14334A] leading-snug">
                          {isStudent ? app.projectTitle : app.studentName}
                        </h4>
                        <p className="text-xs text-[#526575] truncate">
                          {isStudent
                            ? app.organization
                            : app.studentHeadline || app.studentAffiliation}
                        </p>
                        {!isStudent && (
                          <p className="text-[11px] text-[#64748B] mt-0.5">
                            Project: <strong className="text-[#14334A]">{app.projectTitle}</strong>
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <span
                        className={`text-[10px] font-bold px-2.5 py-1 rounded-full border ${statusBadgeClass(app)}`}
                      >
                        {isStudent ? app.status : statusLabel(app)}
                      </span>
                      {!isStudent && app.projectStatus === 'in_progress' && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#14334A] text-white">
                          Assigned
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Key Matching Skills (NPO) or Intro Snippet */}
                  {!isStudent && match ? (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {match.matched.slice(0, 5).map((m) => (
                        <span
                          key={m.name}
                          className="text-[10px] font-semibold text-[#166534] bg-[#F0FDF4] px-2 py-0.5 rounded-md border border-[#BBF7D0]"
                        >
                          {m.name}
                        </span>
                      ))}
                      {match.matched.length === 0 && (
                        <span className="text-[11px] text-[#64748B]">
                          {match.hasEnoughInfo
                            ? '0 matching required skills'
                            : 'Open Review Application to inspect skills'}
                        </span>
                      )}
                    </div>
                  ) : (
                    <p className="text-xs text-[#64748B] line-clamp-2 bg-[#FAF9F6] p-2.5 rounded-xl border border-[#E5E7EB]">
                      "{app.introMessage}"
                    </p>
                  )}

                  {/* Card Actions */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span className="text-[11px] text-[#94A3B8]">
                      Applied {app.submittedAt}
                    </span>

                    <div className="flex flex-wrap items-center gap-2">
                      {!isStudent && (
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => {
                            setReviewingAppId(app.id);
                            setActionError(null);
                            setActionSuccess(null);
                          }}
                          className="text-xs"
                        >
                          Review Application
                        </Button>
                      )}

                      {!isStudent &&
                        app.rawStatus === 'accepted' &&
                        app.projectStatus === 'published' &&
                        app.studentId && (
                          <Button
                            variant="outline-subtle"
                            size="sm"
                            disabled={busyAppId === app.id}
                            onClick={() => {
                              setReviewingAppId(app.id);
                              setConfirmAssignAppId(app.id);
                            }}
                            className="text-xs"
                          >
                            Assign Professional
                          </Button>
                        )}

                      <Button
                        variant={isStudent ? 'primary' : 'outline-subtle'}
                        size="sm"
                        onClick={() => {
                          onClose();
                          onOpenConversation(app);
                        }}
                        leftIcon={<MessageSquare size={13} />}
                        className="text-xs"
                      >
                        Open Discussion
                      </Button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </Modal>
  );
}
