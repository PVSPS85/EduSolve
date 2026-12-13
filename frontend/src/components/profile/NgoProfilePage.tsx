import React, { useState, useEffect, useCallback } from 'react';
import { NgoProfileData, Project, NgoVerificationStatus } from '../../types';
import { SAMPLE_NGO_PROFILE } from '../../data/profiles';
import { useAuth } from '../../contexts/AuthContext';
import { profileService, LoadedNgoOrganization } from '../../services/profileService';
import { projectService } from '../../services/projectService';
import { aiService, AiNgoProfileSummaryResponse } from '../../services/aiService';
import Button from '../ui/Button';
import Modal from '../ui/Modal';
import {
  ArrowLeft,
  Building2,
  MapPin,
  Globe,
  Mail,
  ShieldCheck,
  CheckCircle2,
  Clock,
  AlertTriangle,
  X,
  MessageSquare,
  Bookmark,
  BookmarkFilled,
  ExternalLink,
  ArrowRight,
  Info,
  Edit,
  Check,
  Sparkles,
} from '../icons';

export interface NgoProfilePageProps {
  ngoProfile?: NgoProfileData;
  organizationId?: string;
  onBack: () => void;
  onSelectProject: (project: Project) => void;
  onViewAllOrgProjects: (orgName: string) => void;
  onOpenConversation?: () => void;
}

function mapDbVerificationStatus(status: string | undefined): NgoVerificationStatus {
  switch (status) {
    case 'verified':
      return 'verified';
    case 'additional_information_required':
      return 'additional-info';
    case 'rejected':
      return 'rejected';
    default:
      return 'pending';
  }
}

export default function NgoProfilePage({
  ngoProfile,
  organizationId,
  onBack,
  onSelectProject,
  onViewAllOrgProjects,
  onOpenConversation,
}: NgoProfilePageProps) {
  const { user, refreshProfile } = useAuth();
  const [orgRecord, setOrgRecord] = useState<LoadedNgoOrganization | null>(null);
  const [orgProjects, setOrgProjects] = useState<Project[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(!ngoProfile);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isFollowing, setIsFollowing] = useState(false);

  // Edit Organization Modal state
  const [editOpen, setEditOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [aiSummary, setAiSummary] = useState<AiNgoProfileSummaryResponse | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const handleGenerateAiSummary = async () => {
    if (aiLoading || !orgRecord?.id) return;
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await aiService.summarizeNgoProfile(orgRecord.id);
      setAiSummary(res);
    } catch (err) {
      setAiError(
        err instanceof Error ? err.message : 'Unable to generate AI organization summary.',
      );
    } finally {
      setAiLoading(false);
    }
  };

  const [formDisplayName, setFormDisplayName] = useState('');
  const [formMission, setFormMission] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formFocusAreas, setFormFocusAreas] = useState('');
  const [formCity, setFormCity] = useState('');
  const [formRegion, setFormRegion] = useState('');
  const [formWebsite, setFormWebsite] = useState('');
  const [formContactEmail, setFormContactEmail] = useState('');

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const loadNgoData = useCallback(async () => {
    if (ngoProfile && !organizationId) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setLoadError(null);
    try {
      const loaded = await profileService.fetchNgoOrganization(user?.id ?? null, organizationId);
      setOrgRecord(loaded);
      if (loaded) {
        setFormDisplayName(loaded.display_name);
        setFormMission(loaded.mission ?? '');
        setFormDescription(loaded.description ?? '');
        setFormFocusAreas(loaded.focus_areas.join(', '));
        setFormCity(loaded.city ?? '');
        setFormRegion(loaded.region ?? '');
        setFormWebsite(loaded.website_url ?? '');
        setFormContactEmail(loaded.public_contact_email ?? '');

        const projects = await projectService.fetchOrganizationProjects(loaded.id, loaded.canEdit);
        setOrgProjects(projects);
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load organization profile.');
    } finally {
      setIsLoading(false);
    }
  }, [ngoProfile, organizationId, user?.id]);

  useEffect(() => {
    void loadNgoData();
  }, [loadNgoData]);

  const handleSaveOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orgRecord || !orgRecord.canEdit || isSaving) return;

    const trimmedName = formDisplayName.trim();
    if (trimmedName.length < 2) {
      setSaveError('Organization name must be at least 2 characters.');
      return;
    }

    const trimmedEmail = formContactEmail.trim();
    if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setSaveError('Please enter a valid public contact email address.');
      return;
    }

    const trimmedWebsite = formWebsite.trim();
    if (trimmedWebsite && !/^https?:\/\//i.test(trimmedWebsite)) {
      setSaveError('Website URL must start with http:// or https://.');
      return;
    }

    setIsSaving(true);
    setSaveError(null);
    try {
      const focusAreasArray = formFocusAreas
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      await profileService.updateNgoOrganization(orgRecord.id, {
        display_name: trimmedName,
        mission: formMission.trim() || null,
        description: formDescription.trim() || null,
        focus_areas: focusAreasArray,
        city: formCity.trim() || null,
        region: formRegion.trim() || null,
        website_url: trimmedWebsite || null,
        public_contact_email: trimmedEmail || null,
      });

      await Promise.all([loadNgoData(), refreshProfile()]);
      setEditOpen(false);
      showToast('Organization profile updated.');
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to update organization.');
    } finally {
      setIsSaving(false);
    }
  };

  const displayOrg: NgoProfileData = orgRecord
    ? {
        id: orgRecord.id,
        name: orgRecord.display_name,
        avatar:
          orgRecord.logo_path ||
          SAMPLE_NGO_PROFILE.avatar,
        location: [orgRecord.city, orgRecord.region, orgRecord.country].filter(Boolean).join(', ') || 'India',
        verificationStatus: mapDbVerificationStatus(orgRecord.verification_status),
        registrationType: 'Registered Non-Profit Partner',
        registrationNumber: orgRecord.verification_status.replace(/_/g, ' ').toUpperCase(),
        missionStatement: orgRecord.mission || 'No mission statement added yet.',
        about: orgRecord.description || 'No organization description added yet.',
        focusAreas: orgRecord.focus_areas,
        website: orgRecord.website_url || '',
        contactEmail: orgRecord.public_contact_email || 'Not listed publicly',
        contactRepresentative: orgRecord.memberRole
          ? `Authorized ${orgRecord.memberRole.charAt(0).toUpperCase() + orgRecord.memberRole.slice(1)}`
          : 'Organization Coordinator',
        activeProjectsCount: orgProjects.filter((p) => p.status === 'published').length,
        totalVolunteersEngaged: 0,
      }
    : ngoProfile ?? SAMPLE_NGO_PROFILE;

  const verificationStatus = displayOrg.verificationStatus;
  const activeProjects = orgProjects;

  // Verification Status Badge Rendering
  const renderVerificationDisplay = () => {
    switch (verificationStatus) {
      case 'verified':
        return (
          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#166534] bg-[#F0FDF4] px-3 py-1 rounded-full border border-[#BBF7D0]">
            <CheckCircle2 size={13} className="text-[#16A34A]" />
            <span>Verified Community Partner</span>
          </div>
        );
      case 'pending':
        return (
          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#836527] bg-[#FAF3E5] px-3 py-1 rounded-full border border-[#EDD7AE]">
            <Clock size={13} className="text-[#836527]" />
            <span>Verification Pending Review</span>
          </div>
        );
      case 'additional-info':
        return (
          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#A57E59] bg-[#F4EFE9] px-3 py-1 rounded-full border border-[#C8B294]">
            <AlertTriangle size={13} className="text-[#A57E59]" />
            <span>Additional Compliance Documents Needed</span>
          </div>
        );
      case 'rejected':
        return (
          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#991B1B] bg-[#FEF2F2] px-3 py-1 rounded-full border border-[#FCA5A5]">
            <X size={13} className="text-[#DC2626]" />
            <span>Registration Not Approved</span>
          </div>
        );
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#183047] pb-24 text-left">
      
      {/* Top Sub-Nav Bar */}
      <div className="bg-white border-b border-[#E5E7EB] sticky top-0 z-30 shadow-2xs">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex items-center justify-between">
          <button
            onClick={onBack}
            className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-[#14334A] hover:text-[#70A1A8] py-1.5 px-3 rounded-xl hover:bg-[#FAF9F6] border border-transparent hover:border-[#E5E7EB] transition-colors cursor-pointer"
          >
            <ArrowLeft size={16} />
            <span>Back</span>
          </button>

          {/* Right bar: Member Role & Edit CTA (respecting RLS permissions) */}
          <div className="flex items-center gap-2 text-xs">
            {orgRecord?.memberRole && (
              <span className="px-2.5 py-1 rounded-full bg-[#FAF9F6] border border-[#E5E7EB] text-[#14334A] font-semibold capitalize">
                Role: {orgRecord.memberRole}
              </span>
            )}
            {orgRecord?.canEdit && (
              <Button
                variant="outline-subtle"
                size="sm"
                onClick={() => {
                  setSaveError(null);
                  setEditOpen(true);
                }}
                leftIcon={<Edit size={13} />}
                className="text-xs"
              >
                Edit Organization
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Main Container */}
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8 space-y-6">

        {toastMessage && (
          <div className="bg-[#F0FDF4] border border-[#BBF7D0] text-[#166534] p-3 rounded-2xl text-xs flex items-center gap-2">
            <Check size={16} />
            <span>{toastMessage}</span>
          </div>
        )}

        {isLoading ? (
          <div className="bg-white rounded-3xl border border-[#E5E7EB] p-12 text-center text-sm text-[#64748B]">
            Loading organization profile...
          </div>
        ) : loadError ? (
          <div className="bg-white rounded-3xl border border-[#FECACA] p-8 text-center space-y-3">
            <p className="text-sm font-semibold text-[#B91C1C]">{loadError}</p>
            <Button variant="outline-subtle" size="sm" onClick={() => void loadNgoData()}>
              Retry
            </Button>
          </div>
        ) : !orgRecord && !ngoProfile ? (
          <div className="bg-white rounded-3xl border border-[#E5E7EB] p-10 text-center space-y-2">
            <h2 className="text-base font-bold text-[#14334A]">No Organization Linked</h2>
            <p className="text-xs text-[#64748B]">
              You are not currently an active member of an NGO organization.
            </p>
          </div>
        ) : (
          <>
        
        {/* Verification Status Explanation Banner (When not verified) */}
        {verificationStatus !== 'verified' && (
          <div
            className={`p-4 rounded-2xl border text-xs leading-relaxed flex items-start gap-3 ${
              verificationStatus === 'pending'
                ? 'bg-[#FAF3E5] border-[#EDD7AE] text-[#836527]'
                : verificationStatus === 'additional-info'
                ? 'bg-[#F4EFE9] border-[#C8B294] text-[#A57E59]'
                : 'bg-[#FEF2F2] border-[#FCA5A5] text-[#991B1B]'
            }`}
          >
            <Info size={18} className="shrink-0 mt-0.5" />
            <div>
              <strong className="block font-bold">
                {verificationStatus === 'pending'
                  ? 'Verification in Progress'
                  : verificationStatus === 'additional-info'
                  ? 'Additional Information Requested'
                  : 'Verification Rejected'}
              </strong>
              <span>
                {verificationStatus === 'pending'
                  ? 'Submitted statutory registration documents are being compared against public non-profit registries by the EduSolve trust team.'
                  : verificationStatus === 'additional-info'
                  ? 'Our compliance team has requested a copy of your state non-profit exemption certificate before full verified partner status can be granted.'
                  : 'This organization registration did not meet our community collaboration standards. Problem briefs cannot be published to student volunteers.'}
              </span>
            </div>
          </div>
        )}

        {/* 1. Organization Header Profile Card */}
        <div className="bg-white rounded-3xl border border-[#E5E7EB] p-6 sm:p-8 shadow-[0_4px_24px_rgba(20,51,74,0.04)] relative overflow-hidden">
          {/* Top brand accent ribbon */}
          <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-[#836527] via-[#C8B294] to-[#14334A]" />

          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
            
            {/* Identity */}
            <div className="flex items-start sm:items-center gap-4 sm:gap-5">
              <img
                src={displayOrg.avatar}
                alt={displayOrg.name}
                className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl object-cover border-2 border-white shadow-md shrink-0"
              />

              <div>
                <div className="flex items-center gap-2.5 flex-wrap mb-1">
                  <h1 className="text-xl sm:text-2xl font-extrabold text-[#14334A]">
                    {displayOrg.name}
                  </h1>

                  {renderVerificationDisplay()}
                </div>

                <div className="flex items-center gap-2 text-xs sm:text-sm text-[#64748B] mt-1">
                  <MapPin size={15} className="text-[#70A1A8] shrink-0" />
                  <span className="font-semibold text-[#183047]">{displayOrg.location}</span>
                </div>

                <p className="text-xs text-[#64748B] mt-0.5">
                  {displayOrg.registrationType} • <span className="font-mono text-[#183047]">{displayOrg.registrationNumber}</span>
                </p>
              </div>
            </div>

            {/* Actions */}
            <div className="flex flex-wrap items-center gap-2.5 self-stretch sm:self-auto">
              <Button
                variant="outline-subtle"
                size="sm"
                onClick={() => setIsFollowing(!isFollowing)}
                leftIcon={isFollowing ? <BookmarkFilled size={14} className="text-[#836527]" /> : <Bookmark size={14} />}
                className="flex-1 sm:flex-none text-xs"
              >
                {isFollowing ? 'Following Organization' : 'Follow Organization'}
              </Button>

              <Button
                variant="primary"
                size="sm"
                onClick={onOpenConversation}
                leftIcon={<MessageSquare size={14} />}
                className="flex-1 sm:flex-none text-xs shadow-xs"
              >
                Message Coordinator
              </Button>
              {user && orgRecord?.id && (
                <Button
                  variant="outline-subtle"
                  size="sm"
                  disabled={aiLoading}
                  onClick={() => void handleGenerateAiSummary()}
                  leftIcon={<Sparkles size={14} className="text-[#836527]" />}
                  className="flex-1 sm:flex-none text-xs"
                >
                  {aiLoading ? 'Summarizing...' : 'AI Org Summary'}
                </Button>
              )}
            </div>

          </div>

          {/* Mission Statement Callout */}
          <div className="mt-6 pt-6 border-t border-[#F1F5F9] bg-[#FAF9F6] p-4 rounded-2xl border border-[#E5E7EB]">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#836527] block mb-1">
              Core Community Mission:
            </span>
            <p className="text-xs sm:text-sm text-[#183047] leading-relaxed italic">
              "{displayOrg.missionStatement}"
            </p>
          </div>

        </div>

        {/* AI Organization Summary Card */}
        {(aiLoading || aiError || aiSummary) && (
          <section className="bg-white rounded-3xl border border-[#EDD7AE] p-6 shadow-xs space-y-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold uppercase tracking-wider text-[#14334A] flex items-center gap-2">
                <Sparkles size={16} className="text-[#836527]" />
                <span>AI Organization Summary</span>
              </h2>
              {aiSummary && (
                <button
                  type="button"
                  onClick={() => setAiSummary(null)}
                  className="text-[#94A3B8] hover:text-[#14334A] font-semibold cursor-pointer"
                >
                  Hide
                </button>
              )}
            </div>
            {aiLoading ? (
              <p className="text-[#64748B]">Generating AI summary for this organization...</p>
            ) : aiError ? (
              <div className="p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C]">
                {aiError}
              </div>
            ) : aiSummary ? (
              <div className="space-y-3">
                <p className="text-[#183047] leading-relaxed">{aiSummary.organization_summary}</p>
                {aiSummary.verification_analysis && (
                  <div className="p-3 rounded-xl bg-[#FAF9F6] border border-[#E5E7EB]">
                    <strong className="text-[#14334A] block mb-0.5">Verification Context</strong>
                    <span className="text-[#64748B]">{aiSummary.verification_analysis}</span>
                  </div>
                )}
                {aiSummary.mission_and_focus.length > 0 && (
                  <div>
                    <strong className="text-[#14334A] block mb-1">Mission &amp; Focus</strong>
                    <ul className="space-y-1 text-[#64748B]">
                      {aiSummary.mission_and_focus.map((m, i) => (
                        <li key={i}>• {m}</li>
                      ))}
                    </ul>
                  </div>
                )}
                <p className="text-[11px] text-[#94A3B8] pt-2 border-t border-[#F1F5F9]">
                  {aiSummary.disclaimer}
                </p>
              </div>
            ) : null}
          </section>
        )}

        {/* 2. Content Sections: About, Focus Areas & Active Projects */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          
          {/* Main Column (8 cols): About, Focus Areas, Recent & Active Projects */}
          <div className="lg:col-span-8 space-y-6">
            
            {/* About The Organization */}
            <section className="bg-white rounded-3xl border border-[#E5E7EB] p-6 shadow-xs">
              <h2 className="text-sm font-bold uppercase tracking-wider text-[#14334A] mb-3 flex items-center gap-2">
                <Building2 size={16} className="text-[#70A1A8]" />
                <span>About {displayOrg.name}</span>
              </h2>
              <p className="text-xs sm:text-sm text-[#183047] leading-relaxed">
                {displayOrg.about}
              </p>
            </section>

            {/* Main Focus Areas */}
            <section className="bg-white rounded-3xl border border-[#E5E7EB] p-6 shadow-xs">
              <h2 className="text-sm font-bold uppercase tracking-wider text-[#14334A] mb-3">
                Main Focus Areas & Programs
              </h2>
              <div className="flex flex-wrap gap-1.5">
                {displayOrg.focusAreas.length === 0 ? (
                  <p className="text-xs text-[#94A3B8]">No focus areas specified yet.</p>
                ) : (
                  displayOrg.focusAreas.map((area) => (
                    <span
                      key={area}
                      className="text-xs px-3 py-1.5 rounded-xl bg-[#FAF9F6] text-[#14334A] border border-[#E5E7EB] font-medium"
                    >
                      {area}
                    </span>
                  ))
                )}
              </div>
            </section>

            {/* Active & Recent Project Briefs */}
            <section className="bg-white rounded-3xl border border-[#E5E7EB] p-6 shadow-xs">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-sm font-bold uppercase tracking-wider text-[#14334A] flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-[#16A34A]" />
                  <span>Active Community Problem Briefs</span>
                </h2>
                <button
                  onClick={() => onViewAllOrgProjects(displayOrg.name)}
                  className="text-xs text-[#70A1A8] font-semibold hover:underline cursor-pointer"
                >
                  View on Feed
                </button>
              </div>

              <div className="space-y-4">
                {activeProjects.length === 0 ? (
                  <p className="text-xs text-[#94A3B8]">No community project briefs posted yet.</p>
                ) : (
                  activeProjects.map((project) => (
                  <div
                    key={project.id}
                    className="p-4 rounded-2xl bg-[#FAF9F6] border border-[#E5E7EB] hover:border-[#70A1A8] transition-all flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs group"
                  >
                    <div className="flex items-start sm:items-center gap-3 min-w-0">
                      <img
                        src={project.image}
                        alt={project.title}
                        className="w-14 h-14 rounded-xl object-cover shrink-0 border border-[#E5E7EB]"
                      />
                      <div className="min-w-0">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-[#70A1A8] block">
                          {project.category} · {project.duration}
                        </span>
                        <h4
                          onClick={() => onSelectProject(project)}
                          className="font-bold text-sm text-[#14334A] group-hover:text-[#1E4663] transition-colors truncate cursor-pointer"
                        >
                          {project.title}
                        </h4>
                        <span className="text-[11px] text-[#64748B]">
                          {project.teamSize} • {project.commitment}
                        </span>
                      </div>
                    </div>

                    <Button
                      variant="outline-subtle"
                      size="sm"
                      onClick={() => onSelectProject(project)}
                      rightIcon={<ArrowRight size={13} />}
                      className="shrink-0 text-xs self-stretch sm:self-auto justify-center"
                    >
                      View Details
                    </Button>
                  </div>
                  ))
                )}
              </div>
            </section>

          </div>

          {/* Right Column (4 cols): Public Contact & Organization Stats */}
          <div className="lg:col-span-4 space-y-6">
            
            {/* Authorized Public Contact Information */}
            <section className="bg-white rounded-3xl border border-[#E5E7EB] p-6 shadow-xs space-y-3.5 text-xs">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#14334A] block pb-2 border-b border-[#F1F5F9]">
                Authorized Contact Information
              </h3>

              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#94A3B8] block">
                  Coordinator Representative
                </span>
                <span className="font-semibold text-[#183047] block mt-0.5">
                  {displayOrg.contactRepresentative}
                </span>
              </div>

              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#94A3B8] block">
                  Official Communication Email
                </span>
                <div className="flex items-center gap-1.5 text-[#14334A] mt-0.5 font-medium">
                  <Mail size={13} className="text-[#70A1A8]" />
                  <span>{displayOrg.contactEmail}</span>
                </div>
              </div>

              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#94A3B8] block">
                  Official Public Website
                </span>
                {displayOrg.website ? (
                  <a
                    href={displayOrg.website}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-1 text-[#70A1A8] hover:underline font-semibold mt-0.5"
                  >
                    <Globe size={13} />
                    <span>{displayOrg.website}</span>
                    <ExternalLink size={11} className="text-[#94A3B8]" />
                  </a>
                ) : (
                  <span className="text-[#94A3B8] block mt-0.5">Not provided</span>
                )}
              </div>
            </section>

            {/* Quick Community Metrics */}
            <section className="bg-white rounded-3xl border border-[#E5E7EB] p-6 shadow-xs text-xs space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#14334A] block pb-2 border-b border-[#F1F5F9]">
                Community Engagement
              </h3>

              <div className="flex justify-between py-1 border-b border-[#F1F5F9]">
                <span className="text-[#64748B]">Active Community Briefs:</span>
                <strong className="text-[#14334A]">{displayOrg.activeProjectsCount}</strong>
              </div>

              <div className="flex justify-between py-1 border-b border-[#F1F5F9]">
                <span className="text-[#64748B]">Student Cohorts Completed:</span>
                <strong className="text-[#14334A]">4 Cohorts</strong>
              </div>

              <div className="flex justify-between py-1">
                <span className="text-[#64748B]">Zero-Expense Policy:</span>
                <span className="text-[#16A34A] font-bold">100% Guaranteed</span>
              </div>
            </section>

            {/* Safety & Verification Notice */}
            <div className="p-4 rounded-2xl bg-[#FAF9F6] border border-[#E5E7EB] text-[11px] text-[#64748B] space-y-1">
              <div className="flex items-center gap-1.5 font-bold text-[#14334A]">
                <ShieldCheck size={14} className="text-[#70A1A8]" />
                <span>EduSolve Trust Standard</span>
              </div>
              <p className="leading-relaxed">
                Organizations undergo independent documentation checks. Verification indicates review of submitted non-profit filings and does not constitute government endorsement.
              </p>
            </div>

          </div>

        </div>
          </>
        )}

      </div>

      {/* Edit Organization Modal */}
      <Modal
        isOpen={editOpen}
        onClose={() => setEditOpen(false)}
        title="Edit Organization Profile"
        description="Update public organization details visible to student volunteers."
        maxWidth="md"
      >
        <form onSubmit={(e) => void handleSaveOrg(e)} className="text-left -mt-2 space-y-3">
          {saveError && (
            <div className="bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] p-2.5 rounded-xl text-xs">
              {saveError}
            </div>
          )}
          <div>
            <label className="text-xs font-semibold text-[#14334A] block mb-1">Display Name</label>
            <input
              type="text"
              required
              minLength={2}
              value={formDisplayName}
              onChange={(e) => setFormDisplayName(e.target.value)}
              className="w-full bg-[#FAF9F6] text-xs text-[#183047] p-2.5 rounded-xl border border-[#E5E7EB] focus:border-[#70A1A8] outline-none"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-[#14334A] block mb-1">Mission Statement</label>
            <textarea
              rows={2}
              value={formMission}
              onChange={(e) => setFormMission(e.target.value)}
              className="w-full bg-[#FAF9F6] text-xs text-[#183047] p-2.5 rounded-xl border border-[#E5E7EB] focus:border-[#70A1A8] outline-none"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-[#14334A] block mb-1">About Organization</label>
            <textarea
              rows={3}
              value={formDescription}
              onChange={(e) => setFormDescription(e.target.value)}
              className="w-full bg-[#FAF9F6] text-xs text-[#183047] p-2.5 rounded-xl border border-[#E5E7EB] focus:border-[#70A1A8] outline-none"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-[#14334A] block mb-1">
              Focus Areas (comma-separated)
            </label>
            <input
              type="text"
              value={formFocusAreas}
              onChange={(e) => setFormFocusAreas(e.target.value)}
              placeholder="Education, Digital Literacy, Rural Health"
              className="w-full bg-[#FAF9F6] text-xs text-[#183047] p-2.5 rounded-xl border border-[#E5E7EB] focus:border-[#70A1A8] outline-none"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-xs font-semibold text-[#14334A] block mb-1">City</label>
              <input
                type="text"
                value={formCity}
                onChange={(e) => setFormCity(e.target.value)}
                className="w-full bg-[#FAF9F6] text-xs text-[#183047] p-2.5 rounded-xl border border-[#E5E7EB] focus:border-[#70A1A8] outline-none"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-[#14334A] block mb-1">Region / State</label>
              <input
                type="text"
                value={formRegion}
                onChange={(e) => setFormRegion(e.target.value)}
                className="w-full bg-[#FAF9F6] text-xs text-[#183047] p-2.5 rounded-xl border border-[#E5E7EB] focus:border-[#70A1A8] outline-none"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label className="text-xs font-semibold text-[#14334A] block mb-1">Website URL</label>
              <input
                type="url"
                value={formWebsite}
                onChange={(e) => setFormWebsite(e.target.value)}
                className="w-full bg-[#FAF9F6] text-xs text-[#183047] p-2.5 rounded-xl border border-[#E5E7EB] focus:border-[#70A1A8] outline-none"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-[#14334A] block mb-1">Public Email</label>
              <input
                type="email"
                value={formContactEmail}
                onChange={(e) => setFormContactEmail(e.target.value)}
                className="w-full bg-[#FAF9F6] text-xs text-[#183047] p-2.5 rounded-xl border border-[#E5E7EB] focus:border-[#70A1A8] outline-none"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-[#E5E7EB]">
            <Button type="button" variant="outline-subtle" size="sm" onClick={() => setEditOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={isSaving}>
              {isSaving ? 'Saving...' : 'Save Changes'}
            </Button>
          </div>
        </form>
      </Modal>

    </div>
  );
}
