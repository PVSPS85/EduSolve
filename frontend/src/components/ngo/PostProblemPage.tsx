import React, { useState, useEffect, useCallback } from 'react';
import { Project, NgoVerificationStatus } from '../../types';
import { useAuth } from '../../contexts/AuthContext';
import { projectService, mapUiWorkModeToDb, ProjectCreateInput } from '../../services/projectService';
import { aiService, AiProblemStructureResponse } from '../../services/aiService';
import Button from '../ui/Button';
import Badge from '../ui/Badge';
import Input from "../ui/Input";
import Select from "../ui/Select";
import AlertBanner from "../ui/AlertBanner";
import PostProblemPreviewModal from './PostProblemPreviewModal';
import AiPlanReviewPanel from './AiPlanReviewPanel';
import {
  ArrowLeft,
  ShieldCheck,
  CheckCircle2,
  Clock,
  Plus,
  Trash2,
  Upload,
  ImageIcon,
  Eye,
  Info,
  AlertTriangle,
  Building2,
  X,
  FileCheck,
  Sparkles,
} from "../ui/icons";

export interface PostProblemPageProps {
  onBackToFeed: () => void;
  onProjectPublished: (newProject: Project) => void;
  initialProject?: Project | null;
  organizationName?: string;
  initialVerificationStatus?: NgoVerificationStatus;
}

export default function PostProblemPage({
  onBackToFeed,
  onProjectPublished,
  initialProject = null,
  organizationName = 'Organization',
  initialVerificationStatus = 'verified',
}: PostProblemPageProps) {
  const { organization } = useAuth();
  const effectiveOrgName = organization?.display_name || organizationName;
  const effectiveOrgId = organization?.id || null;
  const canPublishReal =
    organization !== null
      ? organization.verification_status === 'verified' && organization.project_posting_enabled
      : initialVerificationStatus === 'verified';

  const [verificationStatus, setVerificationStatus] = useState<NgoVerificationStatus>(
    canPublishReal ? 'verified' : 'pending',
  );

  useEffect(() => {
    if (organization) {
      setVerificationStatus(
        organization.verification_status === 'verified' && organization.project_posting_enabled
          ? 'verified'
          : 'pending',
      );
    }
  }, [organization]);

  // NGO-owned projects list & editing state
  const [orgProjects, setOrgProjects] = useState<Project[]>([]);
  const [loadingProjects, setLoadingProjects] = useState(false);
  const [editingProjectId, setEditingProjectId] = useState<string | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);

  // Form Fields State
  // Section A: Basic info
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<Project['category']>('Digital Literacy');
  const [description, setDescription] = useState('');
  const [longDescription, setLongDescription] = useState('');
  const [whyItMatters, setWhyItMatters] = useState('');

  // Section B: Requirements
  const [skills, setSkills] = useState<string[]>([]);
  const [newSkillInput, setNewSkillInput] = useState('');
  const [duration, setDuration] = useState('4 Weeks');
  const [durationWeeks, setDurationWeeks] = useState(4);
  const [workMode, setWorkMode] = useState<'Remote' | 'Hybrid' | 'In-Person'>('Hybrid');
  const [commitment, setCommitment] = useState('4-5 hrs/week');
  const [teamSize, setTeamSize] = useState('');
  const [location, setLocation] = useState('');
  const [constraints, setConstraints] = useState<string>('');

  // Section C: Deliverables & Expectations
  const [expectedOutcome, setExpectedOutcome] = useState('');
  const [deliverables, setDeliverables] = useState<string[]>([]);
  const [newDeliverableInput, setNewDeliverableInput] = useState('');
  const [completionCriteria, setCompletionCriteria] = useState('');
  const [collaborationExpectations, setCollaborationExpectations] = useState('');
  const [materialExpenses, setMaterialExpenses] = useState('');
  const [additionalNotes, setAdditionalNotes] = useState('');

  // Preview Modal State
  const [previewModalOpen, setPreviewModalOpen] = useState(false);

  // Status & Validation
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [publishSuccess, setPublishSuccess] = useState(false);
  const [draftSavedToast, setDraftSavedToast] = useState(false);
  const [lifecycleBusyId, setLifecycleBusyId] = useState<string | null>(null);

  // Two-stage AI-assisted problem creation ('intake' -> 'review')
  const [wizardStage, setWizardStage] = useState<'intake' | 'review'>(
    initialProject ? 'review' : 'intake',
  );
  const [plainProblemInput, setPlainProblemInput] = useState('');
  const [desiredCompletionDate, setDesiredCompletionDate] = useState('');
  const [additionalContext, setAdditionalContext] = useState('');

  // AI Problem Structuring state (review-before-save/publish)
  const [aiStructuring, setAiStructuring] = useState(false);
  const [aiStructureError, setAiStructureError] = useState<string | null>(null);
  const [aiProposal, setAiProposal] = useState<AiProblemStructureResponse | null>(null);

  const applyProposalToReviewForm = (proposal: AiProblemStructureResponse) => {
    setTitle(proposal.suggested_title.slice(0, 180));
    setDescription(proposal.short_description.slice(0, 300));
    setLongDescription(
      proposal.problem_statement_refined.trim() || plainProblemInput.trim(),
    );
    setWhyItMatters(
      proposal.expected_social_impact.trim() ||
        proposal.intended_beneficiaries.trim() ||
        '',
    );
    if (proposal.required_skills.length > 0) {
      setSkills(proposal.required_skills);
    } else if (skills.length === 0) {
      setSkills(['Communication']);
    }
    if (proposal.deliverables.length > 0) {
      setDeliverables(proposal.deliverables);
    }
    if (proposal.objectives.length > 0) {
      setExpectedOutcome(proposal.objectives[0]);
    }
    setDurationWeeks(proposal.estimated_duration_weeks || 6);
    setDuration(`${proposal.estimated_duration_weeks || 6} Weeks`);
    setCommitment(`${proposal.estimated_weekly_hours || 5} hrs/week`);
    setWorkMode(
      proposal.recommended_work_mode === 'onsite'
        ? 'In-Person'
        : proposal.recommended_work_mode === 'hybrid'
          ? 'Hybrid'
          : 'Remote',
    );
    setTeamSize(
      `${proposal.suggested_team_size_min}–${proposal.suggested_team_size_max} Professionals`,
    );
    const constraintParts = [
      ...proposal.constraints_to_clarify,
      additionalContext.trim(),
      desiredCompletionDate ? `Requested completion date: ${desiredCompletionDate}` : '',
    ].filter(Boolean);
    setConstraints(constraintParts.join('\n'));
  };

  const handleStructureWithAi = async () => {
    if (aiStructuring) return;
    if (!effectiveOrgId) {
      setAiStructureError('You must be signed in as an active organization owner or manager to use AI structuring.');
      return;
    }
    const sourceText =
      wizardStage === 'intake' ? plainProblemInput.trim() : longDescription.trim();
    if (sourceText.length < 20) {
      setAiStructureError('Please describe your problem in at least 20 characters so EduSolve AI can analyze it.');
      return;
    }
    setAiStructuring(true);
    setAiStructureError(null);
    try {
      const proposal = await aiService.structureProblem(effectiveOrgId, sourceText, {
        desiredCompletionDate,
        additionalContext,
      });
      setAiProposal(proposal);
      applyProposalToReviewForm(proposal);
      setWizardStage('review');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setAiStructureError(
        err instanceof Error
          ? `${err.message} You can still continue manually and save a basic draft.`
          : 'Unable to generate AI project plan right now. You can continue manually and save a basic draft.',
      );
    } finally {
      setAiStructuring(false);
    }
  };

  const handleContinueManually = () => {
    if (plainProblemInput.trim() && !longDescription.trim()) {
      setLongDescription(plainProblemInput.trim());
    }
    if (plainProblemInput.trim() && !description.trim()) {
      setDescription(plainProblemInput.trim().slice(0, 180));
    }
    if (skills.length === 0) {
      setSkills(['Communication']);
    }
    const extraParts = [
      additionalContext.trim(),
      desiredCompletionDate ? `Requested completion date: ${desiredCompletionDate}` : '',
    ].filter(Boolean);
    if (extraParts.length > 0 && !constraints.trim()) {
      setConstraints(extraParts.join('\n'));
    }
    setAiStructureError(null);
    setWizardStage('review');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const loadOrgProjects = useCallback(async () => {
    if (!effectiveOrgId) return;
    setLoadingProjects(true);
    try {
      const list = await projectService.fetchOrganizationProjects(effectiveOrgId, true);
      setOrgProjects(list);
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Unable to load organization projects.');
    } finally {
      setLoadingProjects(false);
    }
  }, [effectiveOrgId]);

  useEffect(() => {
    void loadOrgProjects();
  }, [loadOrgProjects]);

  const populateFormFromProject = (proj: Project) => {
    setEditingProjectId(proj.id);
    setTitle(proj.title);
    setCategory(proj.category);
    setDescription(proj.description);
    setLongDescription(proj.longDescription);
    setWhyItMatters(proj.whyItMatters);
    setSkills(proj.skills.length > 0 ? proj.skills : ['Communication']);
    setDurationWeeks(proj.durationWeeks || 4);
    setDuration(`${proj.durationWeeks || 4} Weeks`);
    setWorkMode(proj.workMode);
    setCommitment(`${proj.weeklyCommitmentHours ?? 5} hrs/week`);
    setTeamSize(proj.teamSize);
    setDeliverables(proj.deliverables.length > 0 ? proj.deliverables : ['Project deliverable']);
    setConstraints(proj.constraints.join('\n'));
    setMaterialExpenses(proj.materialExpenses);
    setPublishSuccess(false);
    setApiError(null);
  };

  useEffect(() => {
    if (initialProject) {
      populateFormFromProject(initialProject);
      setWizardStage('review');
    } else {
      resetFormForNew();
      setWizardStage('intake');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialProject?.id]);

  const resetFormForNew = () => {
    setEditingProjectId(null);
    setTitle('');
    setDescription('');
    setLongDescription('');
    setWhyItMatters('');
    setExpectedOutcome('');
    setPublishSuccess(false);
    setApiError(null);
  };

  useEffect(() => {
    if (initialProject) {
      populateFormFromProject(initialProject);
      setWizardStage('review');
    } else {
      resetFormForNew();
      setWizardStage('intake');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialProject?.id]);

  const parseHoursInt = (val: string): number => {
    const match = val.match(/\d+/);
    const num = match ? Number.parseInt(match[0], 10) : 5;
    return Math.max(1, Math.min(60, num));
  };

  const parseTeamBounds = (val: string): { min: number; max: number } => {
    const nums = val.match(/\d+/g)?.map((n) => Number.parseInt(n, 10)) ?? [];
    const min = Math.max(1, Math.min(20, nums[0] ?? 1));
    const max = Math.max(min, Math.min(20, nums[1] ?? min));
    return { min, max };
  };

  // Skill tag add/remove
  const handleAddSkill = () => {
    if (newSkillInput.trim() && !skills.includes(newSkillInput.trim())) {
      setSkills([...skills, newSkillInput.trim()]);
      setNewSkillInput('');
    }
  };

  const handleRemoveSkill = (skillToRemove: string) => {
    if (skills.length > 1) {
      setSkills(skills.filter((s) => s !== skillToRemove));
    }
  };

  // Deliverable add/remove
  const handleAddDeliverable = () => {
    if (newDeliverableInput.trim()) {
      setDeliverables([...deliverables, newDeliverableInput.trim()]);
      setNewDeliverableInput('');
    }
  };

  const handleRemoveDeliverable = (index: number) => {
    if (deliverables.length > 1) {
      setDeliverables(deliverables.filter((_, idx) => idx !== index));
    }
  };

  // Validation (forSaveDraft allows optional whyItMatters per project-create contract)
  const validateForm = (forSaveDraft = false) => {
    const newErrors: Record<string, string> = {};

    if (title.trim().length < 5) newErrors.title = 'Project title must be at least 5 characters.';
    if (description.trim().length < 20)
      newErrors.description = 'Short feed description must be at least 20 characters.';
    if (description.length > 300)
      newErrors.description = 'Short description must be 300 characters or less.';
    if (longDescription.trim().length < 20)
      newErrors.longDescription = 'Detailed problem statement must be at least 20 characters.';
    if (!forSaveDraft && !whyItMatters.trim())
      newErrors.whyItMatters = 'Please explain why this problem matters.';
    if (skills.length === 0) newErrors.skills = 'At least one required skill is needed.';

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const buildPayload = (): Omit<ProjectCreateInput, 'organization_id'> => {
    const { min, max } = parseTeamBounds(teamSize);
    return {
      title: title.trim(),
      category,
      short_description: description.trim(),
      problem_statement: longDescription.trim(),
      why_it_matters: whyItMatters.trim() || null,
      objectives: expectedOutcome.trim()
        ? [expectedOutcome.trim()]
        : ['Coordinate with community partners on milestone deliverables.'],
      required_skills: skills,
      expected_deliverables: deliverables,
      duration_weeks: Math.max(1, Math.min(52, durationWeeks || 4)),
      work_mode: mapUiWorkModeToDb(workMode),
      weekly_commitment_hours: parseHoursInt(commitment),
      team_size_min: min,
      team_size_max: max,
      constraints: constraints.trim() || null,
      material_expenses: materialExpenses.trim() || null,
      cover_image_path: null,
    };
  };

  // Save Draft (calls project-create or project-update Edge Function)
  const handleSaveDraft = async () => {
    setApiError(null);
    if (!effectiveOrgId) {
      setApiError('You must be signed in as an active NPO owner or manager to save drafts.');
      return;
    }
    if (!validateForm(true)) return;

    setIsSubmitting(true);
    try {
      const payload = buildPayload();
      let saved: Project;
      if (editingProjectId) {
        saved = await projectService.updateProject(editingProjectId, payload);
      } else {
        saved = await projectService.createDraftProject({
          organization_id: effectiveOrgId,
          ...payload,
        });
        setEditingProjectId(saved.id);
      }
      setErrors({});
      await loadOrgProjects();
      setDraftSavedToast(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      setTimeout(() => setDraftSavedToast(false), 4500);
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Failed to save draft.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Publish (saves/creates draft then calls project-publish Edge Function)
  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setApiError(null);
    if (verificationStatus !== 'verified') return;
    if (!effectiveOrgId) {
      setApiError('You must be signed in as an active NPO owner or manager to publish.');
      return;
    }
    if (!validateForm()) return;

    setIsSubmitting(true);
    try {
      const payload = buildPayload();
      let targetId = editingProjectId;
      if (targetId) {
        await projectService.updateProject(targetId, payload);
      } else {
        const draft = await projectService.createDraftProject({
          organization_id: effectiveOrgId,
          ...payload,
        });
        targetId = draft.id;
        setEditingProjectId(draft.id);
      }

      const published = await projectService.publishProject(targetId);
      await loadOrgProjects();
      setPublishSuccess(true);
      onProjectPublished(published);
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Failed to publish project.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleLifecyclePublish = async (projectId: string) => {
    setApiError(null);
    setLifecycleBusyId(projectId);
    try {
      const published = await projectService.publishProject(projectId);
      await loadOrgProjects();
      onProjectPublished(published);
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Failed to publish project.');
    } finally {
      setLifecycleBusyId(null);
    }
  };

  const handleLifecycleClose = async (projectId: string) => {
    setApiError(null);
    setLifecycleBusyId(projectId);
    try {
      await projectService.closeProject(projectId);
      await loadOrgProjects();
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Failed to close project.');
    } finally {
      setLifecycleBusyId(null);
    }
  };

  // Quick auto-fill helper for rapid prototype inspection
  const handleAutoFill = () => {
    setTitle('Youth STEM Coding Playbook for Community Libraries');
    setCategory('STEM & Coding');
    setDescription(
      'Create 6 modular Scratch & Python game-building tutorials for children visiting urban community branches after school.'
    );
    setLongDescription(
      'Public libraries in our neighborhood provide vital safe spaces for youth after 3:30pm. However, branch staff lack structured computational thinking curricula to guide students beyond passive web browsing. This professional squad will design and pilot hands-on coding modules that branch librarians can easily run.'
    );
    setWhyItMatters(
      'Over 250 youth visit our westside branch weekly. Early exposure to computational creative expression significantly builds interest in technology careers before secondary school tracking begins.'
    );
    setExpectedOutcome(
      'At least 60 elementary and middle school attendees complete self-directed interactive game projects.'
    );
    setCompletionCriteria('All 6 modules tested in-person with student cohorts and validated for zero-cost browser execution.');
    setSkills(['Python', 'Scratch', 'Curriculum Design', 'Child Pedagogy', 'Graphic Design']);
    setDuration('6 Weeks');
    setDurationWeeks(6);
    setCommitment('4-5 hrs/week');
    setWorkMode('Hybrid');
    setTeamSize('3-4 Professional Volunteers');
    setLocation('Chicago, IL (Westside Hub)');
    setErrors({});
  };

  const isVerified = verificationStatus === 'verified';

  // Prototype project object for preview modal
  const previewProjectObj: Project = {
    id: 'preview-draft',
    title: title || 'Youth STEM Coding Playbook for Community Libraries',
    organization: organizationName,
    organizationType: 'Verified Community Organization',
    organizationAvatar: 'https://images.unsplash.com/photo-1582213782179-e0d53f98f2ca?crop=entropy&cs=tinysrgb&fit=crop&w=120&h=120',
    organizationCity: location || 'Chicago, IL',
    isVerified: isVerified,
    postingApproved: isVerified,
    category,
    description:
      description ||
      'Create 6 modular Scratch & Python game-building tutorials for children visiting urban community branches after school.',
    longDescription: longDescription || 'Detailed problem context and operational goals.',
    image: '',
    imageAlt: '',
    skills,
    duration,
    durationWeeks,
    commitment,
    workMode,
    teamSize,
    location,
    whyItMatters: whyItMatters || 'Community challenge importance.',
    objectives: ['Pilot interactive modules', 'Deliver facilitator manual'],
    expectedOutcome: expectedOutcome || 'Community challenge outcomes.',
    deliverables,
    constraints: [constraints],
    supportingMaterials: [{ name: 'Project Brief Spec', type: 'PDF' }],
    volunteerExpectations: collaborationExpectations,
    materialExpenses,
    organizationContact: {
      name: 'Dr. Marcus Vance',
      role: 'Director of Community Programs',
      email: 'director@horizoncommunity.org',
    },
    isOwnListing: true,
  };

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#183047] pb-24 text-left">
      
      {/* 1. Header Navigation Bar */}
      <div className="bg-white border-b border-[#E5E7EB] sticky top-0 z-30 shadow-2xs">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={onBackToFeed}
              className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-[#14334A] hover:text-[#70A1A8] py-1.5 px-3 rounded-xl hover:bg-[#FAF9F6] border border-transparent hover:border-[#E5E7EB] transition-colors cursor-pointer"
            >
              <ArrowLeft size={16} />
              <span>Back to Project Feed</span>
            </button>
            <span className="text-[#D1D5DB] hidden sm:inline">|</span>
            <span className="text-xs font-bold uppercase tracking-wider text-[#836527] bg-[#FAF3E5] px-2.5 py-1 rounded-full border border-[#EDD7AE] hidden sm:inline-flex items-center gap-1">
              <Building2 size={12} />
              <span>NPO Portal</span>
            </span>
          </div>

          {/* Verification Status Badge */}
          <div className="flex items-center gap-2 text-xs">
            <span
              className={`px-3 py-1.5 rounded-xl font-semibold border flex items-center gap-1.5 ${
                isVerified
                  ? 'bg-[#F0FDF4] text-[#166534] border-[#BBF7D0]'
                  : 'bg-[#FAF3E5] text-[#836527] border-[#EDD7AE]'
              }`}
            >
              {isVerified ? (
                <>
                  <ShieldCheck size={13} />
                  <span>{effectiveOrgName} · Verified</span>
                </>
              ) : (
                <>
                  <Clock size={13} />
                  <span>{effectiveOrgName} · Pending Verification</span>
                </>
              )}
            </span>
          </div>
        </div>
      </div>

      {/* Main Page Container */}
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 pt-8">
        
        {/* Page Title & Intro */}
        <div className="mb-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-2">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#14334A] tracking-tight">
              {editingProjectId ? 'Edit Community Problem Brief' : 'Post a Community Problem Brief'}
            </h1>

            {wizardStage === 'review' && !editingProjectId && (
              <Button
                type="button"
                variant="outline-subtle"
                size="sm"
                onClick={() => setWizardStage('intake')}
                className="text-xs self-start sm:self-auto"
              >
                Back to Plain-Language Prompt
              </Button>
            )}
          </div>

          <p className="text-sm text-[#64748B] leading-relaxed">
            {wizardStage === 'intake'
              ? 'Describe your challenge in plain English and share your target date. EduSolve AI will help turn it into an editable project plan.'
              : 'Review and edit every detail below before saving a draft or publishing to professionals.'}
          </p>
        </div>

        {/* Verification Status Warning (If not verified) */}
        {!isVerified && (
          <div className="mb-8 bg-[#FAF3E5] border border-[#EDD7AE] rounded-3xl p-5 sm:p-6 text-[#836527] space-y-2">
            <div className="flex items-center gap-2.5">
              <AlertTriangle size={20} className="text-[#836527] shrink-0" />
              <h3 className="text-sm font-bold text-[#836527]">
                Organization Verification Pending
              </h3>
            </div>
            <p className="text-xs text-[#836527]/90 leading-relaxed">
              Your non-profit registration documents are currently under administrative review. You can draft and preview your problem brief now, but publishing to the public student feed is disabled until statutory verification is approved.
            </p>
          </div>
        )}

        {/* AI Problem Structure Error & Two-Stage Intake */}
        {aiStructureError && (
          <div className="mb-6 bg-[#FEF2F2] border border-[#FECACA] rounded-2xl p-4 text-xs text-[#B91C1C] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span>{aiStructureError}</span>
              <button
                type="button"
                onClick={() => setAiStructureError(null)}
                className="font-bold underline cursor-pointer shrink-0"
              >
                Dismiss
              </button>
            </div>
            {wizardStage === 'intake' && (
              <div>
                <Button
                  type="button"
                  variant="outline-subtle"
                  size="sm"
                  onClick={handleContinueManually}
                  className="text-xs"
                >
                  Continue with Manual Draft
                </Button>
              </div>
            )}
          </div>
        )}

        {wizardStage === 'intake' && (
          <section className="bg-white rounded-3xl border border-[#E5E7EB] p-6 sm:p-8 shadow-xs space-y-6 mb-8">
            <div className="space-y-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#70A1A8] block">
                Step 1 of 2 · Plain-Language Description
              </span>
              <h2 className="text-lg font-bold text-[#14334A]">
                Tell us what your community needs
              </h2>
              <p className="text-xs text-[#64748B] leading-relaxed">
                No technical background is required. EduSolve AI will suggest team size, skills, milestones, and work mode for you to review.
              </p>
            </div>

            <div className="space-y-4">
              <div>
                <label
                  htmlFor="plain-problem-input"
                  className="text-xs font-semibold text-[#14334A] block mb-1.5"
                >
                  Describe the problem in your own words <span className="text-[#A57E59]">*</span>
                </label>
                <textarea
                  id="plain-problem-input"
                  rows={5}
                  placeholder="Example: Our rural learning centers need a simple way for students to practice math lessons on basic Android tablets even when internet is unavailable."
                  value={plainProblemInput}
                  onChange={(e) => {
                    setPlainProblemInput(e.target.value);
                    if (aiStructureError) setAiStructureError(null);
                  }}
                  className="w-full bg-[#FAF9F6] text-xs sm:text-sm text-[#183047] placeholder-[#94A3B8] rounded-xl p-3.5 border border-[#E5E7EB] focus:border-[#70A1A8] focus:ring-2 focus:ring-[#70A1A8]/20 outline-none"
                />
                <p className="text-[11px] text-[#64748B] mt-1">
                  Minimum 20 characters ({plainProblemInput.trim().length}/20).
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="desired-completion-date"
                    className="text-xs font-semibold text-[#14334A] block mb-1.5"
                  >
                    Desired Completion Date (Optional)
                  </label>
                  <input
                    id="desired-completion-date"
                    type="date"
                    value={desiredCompletionDate}
                    onChange={(e) => setDesiredCompletionDate(e.target.value)}
                    className="w-full bg-[#FAF9F6] text-xs sm:text-sm text-[#183047] rounded-xl px-3.5 py-2.5 border border-[#E5E7EB] focus:border-[#70A1A8] outline-none"
                  />
                  <p className="text-[11px] text-[#64748B] mt-1">
                    AI will evaluate whether this target date is realistic.
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="additional-context-input"
                    className="text-xs font-semibold text-[#14334A] block mb-1.5"
                  >
                    Optional Context or Constraints
                  </label>
                  <input
                    id="additional-context-input"
                    type="text"
                    placeholder="e.g., Must work offline, local language support, or weekly in-person visits"
                    value={additionalContext}
                    onChange={(e) => setAdditionalContext(e.target.value)}
                    className="w-full bg-[#FAF9F6] text-xs sm:text-sm text-[#183047] placeholder-[#94A3B8] rounded-xl px-3.5 py-2.5 border border-[#E5E7EB] focus:border-[#70A1A8] outline-none"
                  />
                </div>
              </div>
            </div>

            {aiStructuring && (
              <div className="bg-[#FAF3E5] border border-[#EDD7AE] rounded-2xl p-4 flex items-center gap-3 text-xs text-[#836527]">
                <div className="w-4 h-4 border-2 border-[#836527]/30 border-t-[#836527] rounded-full animate-spin shrink-0" />
                <span>
                  Analyzing your problem, timeline feasibility, and resource plan with EduSolve AI... This can take up to 90 seconds.
                </span>
              </div>
            )}

            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2 border-t border-[#F1F5F9]">
              <button
                type="button"
                onClick={handleContinueManually}
                disabled={aiStructuring}
                className="text-xs font-semibold text-[#64748B] hover:text-[#14334A] underline cursor-pointer disabled:opacity-50"
              >
                Skip AI &amp; Fill Manually
              </button>

              <Button
                type="button"
                variant="primary"
                size="lg"
                disabled={aiStructuring}
                onClick={() => void handleStructureWithAi()}
                leftIcon={<Sparkles size={16} />}
                className="w-full sm:w-auto justify-center"
              >
                {aiStructuring ? 'Generating Project Plan...' : 'Generate Project Plan with AI'}
              </Button>
            </div>
          </section>
        )}

        {wizardStage === 'review' && aiProposal && (
          <div className="mb-8">
            <AiPlanReviewPanel
              proposal={aiProposal}
              desiredCompletionDate={desiredCompletionDate}
              onClearAiSuggestions={() => setAiProposal(null)}
            />
          </div>
        )}

        {/* API Error Banner */}
        {apiError && (
          <div className="mb-6 bg-[#FEF2F2] border border-[#FECACA] rounded-2xl p-4 text-xs text-[#B91C1C] flex items-center justify-between gap-2">
            <span>{apiError}</span>
            <button
              type="button"
              onClick={() => setApiError(null)}
              className="font-bold underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Draft Saved Toast */}
        {draftSavedToast && (
          <div className="mb-6 bg-[#F0FDF4] border border-[#BBF7D0] rounded-2xl p-4 text-xs text-[#166534] flex items-center gap-2">
            <CheckCircle2 size={16} />
            <span>Draft saved successfully to your organization account.</span>
          </div>
        )}

        {/* Publishing Success Banner */}
        {publishSuccess && (
          <div className="mb-8 bg-[#F0FDF4] border border-[#BBF7D0] rounded-3xl p-6 text-center space-y-3 animate-fadeIn">
            <div className="w-12 h-12 rounded-full bg-[#DCFCE7] text-[#16A34A] flex items-center justify-center mx-auto">
              <CheckCircle2 size={26} />
            </div>
            <h3 className="text-xl font-bold text-[#14334A]">
              Problem Brief Published Successfully!
            </h3>
            <p className="text-xs sm:text-sm text-[#166534] max-w-md mx-auto leading-relaxed">
              Your challenge is now live on the EduSolve Shared Project Feed. Professional volunteers will be able to review the deliverables and express interest.
            </p>
            <div className="pt-2 flex justify-center gap-3">
              <Button variant="primary" size="sm" onClick={onBackToFeed}>
                View on Project Feed
              </Button>
            </div>
          </div>
        )}

        {/* Main Unified Form Container (Stage 2: Review & Edit) */}
        {wizardStage === 'review' && (
        <form onSubmit={handlePublish} className="bg-white rounded-3xl border border-[#E5E7EB] p-6 sm:p-10 shadow-[0_4px_24px_rgba(20,51,74,0.04)] space-y-10" noValidate>
          
          {/* ========================================================= */}
          {/* SECTION A: BASIC INFORMATION */}
          {/* ========================================================= */}
          <div className="space-y-5">
            <div className="border-b border-[#F1F5F9] pb-3">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#70A1A8] block">
                Section A
              </span>
              <h2 className="text-lg font-bold text-[#14334A]">
                Basic Project Information
              </h2>
            </div>

            {/* Project Title */}
            <Input
              label="Project Title"
              required
              placeholder="e.g., Accessible Tablet & Online Banking Modules for Seniors"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (errors.title) setErrors((prev) => ({ ...prev, title: '' }));
              }}
              error={errors.title}
              helperText="Give your project a concise, action-oriented title"
            />

            {/* Category Selection */}
            <div>
              <label className="text-xs font-semibold text-[#14334A] block mb-1.5">
                Impact Category <span className="text-[#A57E59]">*</span>
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {(['Digital Literacy', 'STEM & Coding', 'Resource Access', 'Learning Tools', 'Mentorship'] as const).map(
                  (cat) => {
                    const isSelected = category === cat;
                    return (
                      <button
                        type="button"
                        key={cat}
                        onClick={() => setCategory(cat)}
                        className={`text-xs p-2.5 rounded-xl font-medium border text-center transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-[#14334A] text-white border-[#14334A] shadow-xs'
                            : 'bg-[#FAF9F6] text-[#64748B] border-[#E5E7EB] hover:border-[#C8B294]'
                        }`}
                      >
                        {cat}
                      </button>
                    );
                  }
                )}
              </div>
            </div>

            {/* Short Description for Feed */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-[#14334A]">
                  Short Description for Feed <span className="text-[#A57E59]">*</span>
                </label>
                <span className={`text-[11px] ${description.length > 180 ? 'text-[#EA4335] font-bold' : 'text-[#94A3B8]'}`}>
                  {description.length}/180 chars
                </span>
              </div>
              <textarea
                rows={2}
                maxLength={200}
                placeholder="1-2 sentences summarizing the core problem and volunteer mission on the project feed..."
                value={description}
                onChange={(e) => {
                  setDescription(e.target.value);
                  if (errors.description) setErrors((prev) => ({ ...prev, description: '' }));
                }}
                className={`w-full bg-[#FAF9F6] text-xs sm:text-sm text-[#183047] placeholder-[#94A3B8] rounded-xl p-3 border outline-none transition-all ${
                  errors.description
                    ? 'border-[#EA4335] focus:ring-2 focus:ring-[#EA4335]/20'
                    : 'border-[#E5E7EB] focus:border-[#70A1A8] focus:ring-2 focus:ring-[#70A1A8]/20'
                }`}
              />
              {errors.description && <p className="text-xs text-[#EA4335] mt-1">{errors.description}</p>}
            </div>

            {/* Detailed Problem Statement */}
            <div>
              <label className="text-xs font-semibold text-[#14334A] block mb-1">
                Detailed Problem Statement <span className="text-[#A57E59]">*</span>
              </label>
              <textarea
                rows={4}
                placeholder="Describe the operational challenge in full detail. What is the current gap, what have you tried, and what should professionals know before joining?"
                value={longDescription}
                onChange={(e) => {
                  setLongDescription(e.target.value);
                  if (errors.longDescription) setErrors((prev) => ({ ...prev, longDescription: '' }));
                }}
                className={`w-full bg-[#FAF9F6] text-xs sm:text-sm text-[#183047] placeholder-[#94A3B8] rounded-xl p-3 border outline-none transition-all ${
                  errors.longDescription
                    ? 'border-[#EA4335] focus:ring-2 focus:ring-[#EA4335]/20'
                    : 'border-[#E5E7EB] focus:border-[#70A1A8] focus:ring-2 focus:ring-[#70A1A8]/20'
                }`}
              />
              {errors.longDescription && <p className="text-xs text-[#EA4335] mt-1">{errors.longDescription}</p>}
            </div>

            {/* Why The Problem Matters & Beneficiaries */}
            <div>
              <label className="text-xs font-semibold text-[#14334A] block mb-1">
                Why The Problem Matters & Who Is Affected <span className="text-[#A57E59]">*</span>
              </label>
              <textarea
                rows={3}
                placeholder="Explain the local urgency and constituency impact (e.g., 400 seniors unable to access telehealth portals)..."
                value={whyItMatters}
                onChange={(e) => {
                  setWhyItMatters(e.target.value);
                  if (errors.whyItMatters) setErrors((prev) => ({ ...prev, whyItMatters: '' }));
                }}
                className={`w-full bg-[#FAF9F6] text-xs sm:text-sm text-[#183047] placeholder-[#94A3B8] rounded-xl p-3 border outline-none transition-all ${
                  errors.whyItMatters
                    ? 'border-[#EA4335] focus:ring-2 focus:ring-[#EA4335]/20'
                    : 'border-[#E5E7EB] focus:border-[#70A1A8] focus:ring-2 focus:ring-[#70A1A8]/20'
                }`}
              />
              {errors.whyItMatters && <p className="text-xs text-[#EA4335] mt-1">{errors.whyItMatters}</p>}
            </div>
          </div>

          {/* ========================================================= */}
          {/* SECTION B: REQUIREMENTS & WORKLOAD */}
          {/* ========================================================= */}
          <div className="space-y-5 pt-6 border-t border-[#E5E7EB]">
            <div className="border-b border-[#F1F5F9] pb-3">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#70A1A8] block">
                Section B
              </span>
              <h2 className="text-lg font-bold text-[#14334A]">
                Requirements & Volunteer Workload
              </h2>
            </div>

            {/* Required Skills Tag Input */}
            <div>
              <label className="text-xs font-semibold text-[#14334A] block mb-1.5">
                Required Skills (Dynamic Tags) <span className="text-[#A57E59]">*</span>
              </label>
              
              <div className="flex flex-wrap gap-2 mb-2.5">
                {skills.map((skill) => (
                  <span
                    key={skill}
                    className="inline-flex items-center gap-1.5 bg-[#FAF3E5] text-[#836527] border border-[#EDD7AE] text-xs px-3 py-1.5 rounded-xl font-medium"
                  >
                    <span>{skill}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveSkill(skill)}
                      className="text-[#836527] hover:text-[#EA4335] cursor-pointer"
                      title="Remove skill"
                    >
                      <X size={13} />
                    </button>
                  </span>
                ))}
              </div>

              {/* Add skill field */}
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Type a skill (e.g., Python, Graphic Design, Pedagogy) and press Add..."
                  value={newSkillInput}
                  onChange={(e) => setNewSkillInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddSkill();
                    }
                  }}
                  className="flex-1 bg-[#FAF9F6] text-xs sm:text-sm text-[#183047] placeholder-[#94A3B8] rounded-xl px-3.5 py-2.5 border border-[#E5E7EB] focus:border-[#70A1A8] outline-none"
                />
                <Button variant="outline-subtle" size="sm" type="button" onClick={handleAddSkill}>
                  Add Skill
                </Button>
              </div>
              {errors.skills && <p className="text-xs text-[#EA4335] mt-1">{errors.skills}</p>}
            </div>

            {/* Duration, Work Mode, Commitment Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="text-xs font-semibold text-[#14334A] block mb-1">
                  Expected Duration
                </label>
                <select
                  value={duration}
                  onChange={(e) => {
                    setDuration(e.target.value);
                    setDurationWeeks(e.target.value.includes('4') ? 4 : e.target.value.includes('6') ? 6 : 8);
                  }}
                  className="w-full bg-[#FAF9F6] text-xs text-[#183047] rounded-xl px-3 py-2.5 border border-[#E5E7EB] focus:border-[#70A1A8] outline-none"
                >
                  <option value="4 Weeks">4 Weeks (Sprint)</option>
                  <option value="6 Weeks">6 Weeks (Standard Cohort)</option>
                  <option value="8 Weeks">8 Weeks (Extended Cohort)</option>
                  <option value="Semester-long">Full Semester (12 Weeks)</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-[#14334A] block mb-1">
                  Work Mode
                </label>
                <select
                  value={workMode}
                  onChange={(e) => setWorkMode(e.target.value as any)}
                  className="w-full bg-[#FAF9F6] text-xs text-[#183047] rounded-xl px-3 py-2.5 border border-[#E5E7EB] focus:border-[#70A1A8] outline-none"
                >
                  <option value="Remote">100% Remote</option>
                  <option value="Hybrid">Hybrid (Remote + Site Clinics)</option>
                  <option value="In-Person">In-Person Sessions</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-[#14334A] block mb-1">
                  Weekly Commitment
                </label>
                <select
                  value={commitment}
                  onChange={(e) => setCommitment(e.target.value)}
                  className="w-full bg-[#FAF9F6] text-xs text-[#183047] rounded-xl px-3 py-2.5 border border-[#E5E7EB] focus:border-[#70A1A8] outline-none"
                >
                  <option value="3-4 hrs/week">3-4 hrs/week (Light)</option>
                  <option value="4-5 hrs/week">4-5 hrs/week (Recommended)</option>
                  <option value="5-6 hrs/week">5-6 hrs/week (Intensive)</option>
                </select>
              </div>
            </div>

            {/* Team Size & Location */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Target Team Size"
                placeholder="e.g., 3-4 Professional Volunteers"
                value={teamSize}
                onChange={(e) => setTeamSize(e.target.value)}
              />

              <Input
                label="Operating Location / Hub"
                placeholder="e.g., Chicago, IL (Westside Community Hub)"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
              />
            </div>

            {/* Constraints & Dependencies */}
            <div>
              <label className="text-xs font-semibold text-[#14334A] block mb-1">
                Project Constraints or Dependencies
              </label>
              <input
                type="text"
                placeholder="e.g., Low-bandwidth Chromebook compatibility required. No paid software licenses needed."
                value={constraints}
                onChange={(e) => setConstraints(e.target.value)}
                className="w-full bg-[#FAF9F6] text-xs sm:text-sm text-[#183047] rounded-xl px-3.5 py-2.5 border border-[#E5E7EB] focus:border-[#70A1A8] outline-none"
              />
            </div>
          </div>

          {/* ========================================================= */}
          {/* SECTION C: DELIVERABLES & EXPECTATIONS */}
          {/* ========================================================= */}
          <div className="space-y-5 pt-6 border-t border-[#E5E7EB]">
            <div className="border-b border-[#F1F5F9] pb-3">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#70A1A8] block">
                Section C
              </span>
              <h2 className="text-lg font-bold text-[#14334A]">
                Deliverables & Completion Expectations
              </h2>
            </div>

            {/* Expected Outcomes */}
            <div>
              <label className="text-xs font-semibold text-[#14334A] block mb-1">
                Expected Concrete Outcome <span className="text-[#A57E59]">*</span>
              </label>
              <textarea
                rows={2}
                placeholder="e.g., 50 seniors independently navigate telehealth portals with validated confidence."
                value={expectedOutcome}
                onChange={(e) => {
                  setExpectedOutcome(e.target.value);
                  if (errors.expectedOutcome) setErrors((prev) => ({ ...prev, expectedOutcome: '' }));
                }}
                className={`w-full bg-[#FAF9F6] text-xs sm:text-sm text-[#183047] placeholder-[#94A3B8] rounded-xl p-3 border outline-none transition-all ${
                  errors.expectedOutcome
                    ? 'border-[#EA4335] focus:ring-2 focus:ring-[#EA4335]/20'
                    : 'border-[#E5E7EB] focus:border-[#70A1A8]'
                }`}
              />
              {errors.expectedOutcome && <p className="text-xs text-[#EA4335] mt-1">{errors.expectedOutcome}</p>}
            </div>

            {/* Deliverables List (Dynamic list) */}
            <div>
              <label className="text-xs font-semibold text-[#14334A] block mb-1.5">
                Concrete Deliverables (Itemized List)
              </label>

              <div className="space-y-2 mb-3">
                {deliverables.map((deliv, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#FAF9F6] border border-[#E5E7EB] text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <CheckCircle2 size={15} className="text-[#70A1A8] shrink-0" />
                      <span className="text-[#183047] font-medium">{deliv}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveDeliverable(idx)}
                      className="text-[#94A3B8] hover:text-[#EA4335] p-1 cursor-pointer"
                      title="Remove deliverable"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
              </div>

              {/* Add deliverable */}
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Add another concrete output (e.g., Printable handbook, interactive demo)..."
                  value={newDeliverableInput}
                  onChange={(e) => setNewDeliverableInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddDeliverable();
                    }
                  }}
                  className="flex-1 bg-[#FAF9F6] text-xs sm:text-sm text-[#183047] placeholder-[#94A3B8] rounded-xl px-3.5 py-2.5 border border-[#E5E7EB] focus:border-[#70A1A8] outline-none"
                />
                <Button variant="outline-subtle" size="sm" type="button" onClick={handleAddDeliverable}>
                  Add Output
                </Button>
              </div>
            </div>

            {/* Expected Communication & Mentorship */}
            <div>
              <label className="text-xs font-semibold text-[#14334A] block mb-1">
                Expected Collaboration & Mentorship Cadence
              </label>
              <input
                type="text"
                value={collaborationExpectations}
                onChange={(e) => setCollaborationExpectations(e.target.value)}
                className="w-full bg-[#FAF9F6] text-xs sm:text-sm text-[#183047] rounded-xl px-3.5 py-2.5 border border-[#E5E7EB] focus:border-[#70A1A8] outline-none"
              />
            </div>

            {/* Zero Cost Policy & Material Expenses */}
            <div>
              <label className="text-xs font-semibold text-[#14334A] block mb-1">
                Material, Hosting, or Travel Expense Policy
              </label>
              <input
                type="text"
                value={materialExpenses}
                onChange={(e) => setMaterialExpenses(e.target.value)}
                className="w-full bg-[#FAF9F6] text-xs sm:text-sm text-[#183047] rounded-xl px-3.5 py-2.5 border border-[#E5E7EB] focus:border-[#70A1A8] outline-none"
              />
              <p className="text-[11px] text-[#64748B] mt-1">
                Notice: In accordance with EduSolve policy, professionals must incur zero out-of-pocket costs.
              </p>
            </div>
          </div>

          {/* ========================================================= */}
          {/* SECTION D: PUBLISHING ACTIONS & CLEARANCE */}
          {/* ========================================================= */}
          <div className="pt-6 border-t border-[#E5E7EB] space-y-4">
            {Object.keys(errors).length > 0 && (
              <div className="bg-[#FEF2F2] border border-[#FECACA] rounded-2xl p-4 text-xs text-[#B91C1C] space-y-1">
                <strong className="block font-bold">
                  Please fix the following before continuing:
                </strong>
                <ul className="list-disc list-inside space-y-0.5">
                  {Object.entries(errors).map(([field, msg]) => (
                    <li key={field}>{msg}</li>
                  ))}
                </ul>
              </div>
            )}

            {apiError && (
              <div className="bg-[#FEF2F2] border border-[#FECACA] rounded-2xl p-4 text-xs text-[#B91C1C]">
                {apiError}
              </div>
            )}

            {draftSavedToast && (
              <div className="bg-[#F0FDF4] border border-[#BBF7D0] rounded-2xl p-4 text-xs text-[#166534] flex items-center gap-2">
                <CheckCircle2 size={16} />
                <span>Draft saved to your organization and added to the list above.</span>
              </div>
            )}

            <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
              {/* Draft / Preview actions */}
              <div className="flex items-center gap-2.5 w-full sm:w-auto">
                <Button
                  variant="outline-subtle"
                  size="md"
                  type="button"
                  onClick={() => setPreviewModalOpen(true)}
                  leftIcon={<Eye size={15} />}
                  className="flex-1 sm:flex-none text-xs"
                >
                  Preview Feed Post
                </Button>

                <Button
                  variant="outline-subtle"
                  size="md"
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => void handleSaveDraft()}
                  className="flex-1 sm:flex-none text-xs"
                >
                  {isSubmitting
                    ? 'Saving...'
                    : editingProjectId
                    ? 'Update Draft'
                    : 'Save Draft'}
                </Button>
              </div>

              {/* Primary Publish Button */}
              <div className="w-full sm:w-auto">
                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  disabled={!isVerified || isSubmitting}
                  className={`w-full sm:w-auto justify-center px-8 py-3.5 shadow-md ${
                    !isVerified ? 'opacity-50 cursor-not-allowed' : ''
                  }`}
                >
                  {isSubmitting
                    ? 'Publishing Brief...'
                    : !isVerified
                    ? 'Publishing Disabled (Verification Required)'
                    : 'Publish Problem Brief'}
                </Button>
              </div>
            </div>

            {!isVerified && (
              <p className="text-[11px] text-[#836527] text-right">
                * Publishing unlocks immediately once organization review is complete.
              </p>
            )}
          </div>

        </form>
        )}

      </div>

      <PostProblemPreviewModal
        isOpen={previewModalOpen}
        onClose={() => setPreviewModalOpen(false)}
        previewProjectObj={previewProjectObj}
      />
    </div>
  );
}
