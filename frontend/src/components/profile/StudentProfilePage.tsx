import React, { useState, useEffect, useCallback } from 'react';
import { StudentProfileData } from '../../types';
import { SAMPLE_STUDENT_PROFILE } from '../../data/profiles';
import { useAuth } from '../../contexts/AuthContext';
import {
  profileService,
  mapUiWorkModeToDb,
  StudentSkillRecord,
  StudentPortfolioRecord,
  StudentExperienceRecord,
  StudentCertificationRecord,
} from '../../services/profileService';
import { aiService, AiStudentProfileSummaryResponse } from '../../services/aiService';
import Button from '../ui/Button';
import Badge from '../ui/Badge';
import SkillTag from '../ui/SkillTag';
import Modal from '../ui/Modal';
import StudentProfileEditModal, { StudentEditSection } from './StudentProfileEditModal';
import {
  ArrowLeft,
  School,
  Briefcase,
  Award,
  Globe,
  ExternalLink,
  MessageSquare,
  ShieldCheck,
  Clock,
  Edit,
  Check,
  Sparkles,
  Plus,
  Trash2,
} from "../ui/icons";

export interface StudentProfilePageProps {
  studentProfile?: StudentProfileData;
  viewerRole?: 'student' | 'ngo';
  onBack: () => void;
  onOpenConversation?: () => void;
}

export default function StudentProfilePage({
  studentProfile,
  viewerRole = 'student',
  onBack,
  onOpenConversation,
}: StudentProfilePageProps) {
  const { user, refreshProfile } = useAuth();
  const [activeViewerRole, setActiveViewerRole] = useState<'student' | 'ngo'>(viewerRole);

  const [profile, setProfile] = useState<StudentProfileData>(
    studentProfile ?? {
      ...SAMPLE_STUDENT_PROFILE,
      name: 'Loading...',
      institution: '',
      degree: '',
      bio: '',
      skills: [],
      portfolioLinks: [],
      experience: [],
      education: [],
      certifications: [],
      completedEduSolveContributions: [],
    },
  );
  const [skillRecords, setSkillRecords] = useState<StudentSkillRecord[]>([]);
  const [portfolioRecords, setPortfolioRecords] = useState<StudentPortfolioRecord[]>([]);
  const [experienceRecords, setExperienceRecords] = useState<StudentExperienceRecord[]>([]);
  const [certificationRecords, setCertificationRecords] = useState<StudentCertificationRecord[]>([]);

  const [isLoading, setIsLoading] = useState<boolean>(!studentProfile);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  // Unified Edit Profile Modal
  const [editBioOpen, setEditBioOpen] = useState(false);
  const [editSection, setEditSection] = useState<StudentEditSection>('personal');
  const [tempName, setTempName] = useState('');
  const [tempInstitution, setTempInstitution] = useState('');
  const [tempDegree, setTempDegree] = useState('');
  const [tempStudyYear, setTempStudyYear] = useState<number>(1);
  const [tempBio, setTempBio] = useState('');

  // Availability form state
  const [tempAvailabilityHours, setTempAvailabilityHours] = useState<string>('10');
  const [tempWorkMode, setTempWorkMode] = useState<'Remote' | 'Hybrid' | 'In-Person' | 'Flexible'>('Remote');

  // Skills form state
  const [newSkillName, setNewSkillName] = useState('');

  // Portfolio Links form state
  const [editingPortfolioId, setEditingPortfolioId] = useState<string | null>(null);
  const [portfolioTitle, setPortfolioTitle] = useState('');
  const [portfolioUrl, setPortfolioUrl] = useState('');

  // Experience form state
  const [expRole, setExpRole] = useState('');
  const [expOrg, setExpOrg] = useState('');
  const [expDesc, setExpDesc] = useState('');
  const [expStart, setExpStart] = useState('');
  const [expEnd, setExpEnd] = useState('');
  const [expCurrent, setExpCurrent] = useState(false);

  // Certification form state
  const [certTitle, setCertTitle] = useState('');
  const [certIssuer, setCertIssuer] = useState('');
  const [certDate, setCertDate] = useState('');

  const [privacySettingsOpen, setPrivacySettingsOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [aiSummary, setAiSummary] = useState<AiStudentProfileSummaryResponse | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const handleGenerateAiSummary = async () => {
    if (aiLoading || !profile.id) return;
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await aiService.summarizeStudentProfile(profile.id);
      setAiSummary(res);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to generate AI profile summary.');
    } finally {
      setAiLoading(false);
    }
  };

  const isOwnView = activeViewerRole === 'student';

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const loadStudentData = useCallback(async () => {
    if (studentProfile) {
      setProfile(studentProfile);
      setIsLoading(false);
      return;
    }
    if (!user?.id) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setLoadError(null);
    try {
      const loaded = await profileService.fetchStudentProfile(user.id);
      setProfile(loaded.profile);
      setSkillRecords(loaded.skills);
      setPortfolioRecords(loaded.portfolioItems);
      setExperienceRecords(loaded.experiences);
      setCertificationRecords(loaded.certifications);
      setTempName(loaded.profile.name);
      setTempInstitution(loaded.profile.institution === 'University not specified' ? '' : loaded.profile.institution);
      setTempDegree(loaded.profile.degree === 'Degree not specified' ? '' : loaded.profile.degree);
      setTempStudyYear(loaded.rawStudyYear ?? 1);
      setTempBio(loaded.profile.bio === 'No biography added yet.' ? '' : loaded.profile.bio);
      setTempAvailabilityHours(
        loaded.availabilityHoursPerWeek ? String(loaded.availabilityHoursPerWeek) : '10',
      );
      setTempWorkMode(loaded.profile.preferredWorkMode);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load professional profile.');
    } finally {
      setIsLoading(false);
    }
  }, [studentProfile, user?.id]);

  useEffect(() => {
    void loadStudentData();
  }, [loadStudentData]);

  const handleSaveBio = async () => {
    if (!user?.id) return;
    setIsSaving(true);
    setActionError(null);
    try {
      await profileService.updateStudentProfile(user.id, {
        displayName: tempName,
        bio: tempBio,
        institutionName: tempInstitution,
        degree: tempDegree,
        studyYear: tempStudyYear,
      });
      await Promise.all([loadStudentData(), refreshProfile()]);
      setEditBioOpen(false);
      showToast('Profile updated successfully.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to update profile.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveAvailability = async () => {
    if (!user?.id) return;
    setIsSaving(true);
    setActionError(null);
    try {
      const parsedHours = Number.parseInt(tempAvailabilityHours, 10);
      await profileService.updateStudentProfile(user.id, {
        availabilityHoursPerWeek: Number.isNaN(parsedHours) ? null : Math.max(0, Math.min(80, parsedHours)),
        availability: parsedHours > 10 ? 'available' : parsedHours > 0 ? 'limited' : 'unavailable',
        preferredWorkMode: mapUiWorkModeToDb(tempWorkMode),
      });
      await Promise.all([loadStudentData(), refreshProfile()]);
      setEditBioOpen(false);
      showToast('Availability settings updated.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to update availability.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleAddSkill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id || !newSkillName.trim()) return;
    setIsSaving(true);
    setActionError(null);
    try {
      await profileService.addStudentSkill(user.id, newSkillName);
      setNewSkillName('');
      await loadStudentData();
      showToast('Skill added.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to add skill.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteSkill = async (skillId: string) => {
    setIsSaving(true);
    setActionError(null);
    try {
      await profileService.deleteStudentSkill(skillId);
      await loadStudentData();
      showToast('Skill removed.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to remove skill.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSavePortfolio = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id || !portfolioTitle.trim() || !portfolioUrl.trim()) return;
    setIsSaving(true);
    setActionError(null);
    try {
      if (editingPortfolioId) {
        await profileService.updatePortfolioItem(editingPortfolioId, {
          title: portfolioTitle,
          url: portfolioUrl,
        });
        showToast('Portfolio link updated.');
      } else {
        await profileService.addPortfolioItem(user.id, {
          title: portfolioTitle,
          url: portfolioUrl,
        });
        showToast('Portfolio link added.');
      }
      setEditingPortfolioId(null);
      setPortfolioTitle('');
      setPortfolioUrl('');
      await loadStudentData();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to save portfolio link.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeletePortfolio = async (itemId: string) => {
    setIsSaving(true);
    setActionError(null);
    try {
      await profileService.deletePortfolioItem(itemId);
      await loadStudentData();
      showToast('Portfolio link removed.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to remove portfolio link.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleAddExperience = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id || !expRole.trim() || !expOrg.trim()) return;
    setIsSaving(true);
    setActionError(null);
    try {
      await profileService.addExperience(user.id, {
        role_title: expRole,
        organization_or_project: expOrg,
        description: expDesc,
        start_date: expStart || null,
        end_date: expEnd || null,
        is_current: expCurrent,
      });
      setExpRole('');
      setExpOrg('');
      setExpDesc('');
      setExpStart('');
      setExpEnd('');
      setExpCurrent(false);
      await loadStudentData();
      showToast('Experience added.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to add experience.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteExperience = async (expId: string) => {
    setIsSaving(true);
    setActionError(null);
    try {
      await profileService.deleteExperience(expId);
      await loadStudentData();
      showToast('Experience removed.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to remove experience.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleAddCertification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id || !certTitle.trim()) return;
    setIsSaving(true);
    setActionError(null);
    try {
      await profileService.addCertification(user.id, {
        title: certTitle,
        issuer: certIssuer,
        issue_date: certDate || null,
      });
      setCertTitle('');
      setCertIssuer('');
      setCertDate('');
      await loadStudentData();
      showToast('Certification added.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to add certification.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteCertification = async (certId: string) => {
    setIsSaving(true);
    setActionError(null);
    try {
      await profileService.deleteCertification(certId);
      await loadStudentData();
      showToast('Certification removed.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to remove certification.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#183047] pb-24 text-left">
      {/* Main Container */}
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8 space-y-6">
        
        {/* Toast Alert */}
        {toastMessage && (
          <div className="bg-[#F0FDF4] border border-[#BBF7D0] text-[#166534] p-3 rounded-2xl text-xs flex items-center gap-2 animate-fadeIn">
            <Check size={16} />
            <span>{toastMessage}</span>
          </div>
        )}

        {actionError && (
          <div className="bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] p-3 rounded-2xl text-xs flex items-center justify-between gap-2">
            <span>{actionError}</span>
            <button onClick={() => setActionError(null)} className="font-bold underline cursor-pointer">
              Dismiss
            </button>
          </div>
        )}

        {isLoading ? (
          <div className="bg-white rounded-3xl border border-[#E5E7EB] p-12 text-center text-sm text-[#64748B]">
            Loading professional profile...
          </div>
        ) : loadError ? (
          <div className="bg-white rounded-3xl border border-[#FECACA] p-8 text-center space-y-3">
            <p className="text-sm font-semibold text-[#B91C1C]">{loadError}</p>
            <Button variant="outline-subtle" size="sm" onClick={() => void loadStudentData()}>
              Retry
            </Button>
          </div>
        ) : (
          <>

        {/* 1. Header Profile Banner Card */}
        <div className="bg-white rounded-3xl border border-[#E5E7EB] p-6 sm:p-8 shadow-[0_4px_24px_rgba(20,51,74,0.04)] relative overflow-hidden">
          {/* Subtle top brand accent ribbon */}
          <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-[#14334A] via-[#70A1A8] to-[#EDD7AE]" />

          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
            
            {/* Left: Avatar & Identity */}
            <div className="flex items-start sm:items-center gap-4 sm:gap-5">
              <img
                src={profile.avatar}
                alt={profile.name}
                className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl object-cover border-2 border-white shadow-md"
              />

              <div>
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h1 className="text-xl sm:text-2xl font-extrabold text-[#14334A]">
                    {profile.name}
                  </h1>

                  <span className="text-[11px] font-bold text-[#1E4663] bg-[#EBF4F5] px-2.5 py-0.5 rounded-full border border-[#70A1A8]/40">
                    Verified Collegiate Volunteer
                  </span>
                </div>

                <div className="flex items-center gap-2 text-xs sm:text-sm text-[#64748B] mt-1">
                  <School size={15} className="text-[#70A1A8] shrink-0" />
                  <span className="font-semibold text-[#183047]">{profile.institution}</span>
                </div>

                <p className="text-xs text-[#64748B] mt-0.5">
                  {profile.degree} • <strong className="text-[#14334A] font-medium">{profile.studyYear}</strong>
                </p>
              </div>
            </div>

            {/* Right: Actions based on viewer role */}
            <div className="flex flex-wrap items-center gap-2.5 self-stretch sm:self-auto">
              {isOwnView ? (
                <>
                  <Button
                    variant="outline-subtle"
                    size="sm"
                    onClick={() => {
                      setActionError(null);
                      setEditSection('personal');
                      setTempBio(profile.bio);
                      setTempWorkMode(profile.preferredWorkMode);
                      setEditBioOpen(true);
                    }}
                    leftIcon={<Edit size={14} />}
                    className="flex-1 sm:flex-none text-xs"
                  >
                    Edit Profile
                  </Button>

                  <Button
                    variant="outline-subtle"
                    size="sm"
                    onClick={() => setPrivacySettingsOpen(true)}
                    className="flex-1 sm:flex-none text-xs"
                  >
                    Privacy Settings
                  </Button>
                </>
              ) : (
                <>
                  <Button
                    variant="primary"
                    size="md"
                    onClick={onOpenConversation}
                    leftIcon={<MessageSquare size={15} />}
                    className="flex-1 sm:flex-none text-xs sm:text-sm py-2.5 px-5 shadow-sm"
                  >
                    Message Applicant
                  </Button>
                </>
              )}
              {user && (
                <Button
                  variant="outline-subtle"
                  size="sm"
                  disabled={aiLoading}
                  onClick={() => void handleGenerateAiSummary()}
                  leftIcon={<Sparkles size={14} className="text-[#836527]" />}
                  className="text-xs"
                >
                  {aiLoading ? 'Summarizing...' : 'AI Profile Summary'}
                </Button>
              )}
            </div>

          </div>

          {/* Biography */}
          <div className="mt-6 pt-6 border-t border-[#F1F5F9] text-xs sm:text-sm text-[#183047] leading-relaxed">
            <p>{profile.bio}</p>
          </div>

          {/* Privacy badge notice */}
          <div className="mt-4 pt-4 border-t border-[#F1F5F9] flex items-center justify-between text-[11px] text-[#64748B]">
            <span className="flex items-center gap-1.5">
              <ShieldCheck size={14} className="text-[#70A1A8]" />
              <span>Contact shielding active: Personal phone and home address remain private.</span>
            </span>
            <span className="text-[#94A3B8] hidden sm:inline">Last active today</span>
          </div>

        </div>

        {/* AI Developer Profile Summary Card */}
        {(aiLoading || aiError || aiSummary) && (
          <section className="bg-white rounded-3xl border border-[#EDD7AE] p-6 shadow-xs space-y-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold uppercase tracking-wider text-[#14334A] flex items-center gap-2">
                <Sparkles size={16} className="text-[#836527]" />
                <span>AI Profile Summary</span>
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
              <p className="text-[#64748B]">Generating AI summary from verified profile data...</p>
            ) : aiError ? (
              <div className="p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C]">
                {aiError}
              </div>
            ) : aiSummary ? (
              <div className="space-y-3">
                <p className="text-[#183047] leading-relaxed">{aiSummary.profile_summary}</p>
                {aiSummary.key_skills.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {aiSummary.key_skills.map((sk) => (
                      <SkillTag key={sk} label={sk} size="sm" />
                    ))}
                  </div>
                )}
                {aiSummary.relevant_strengths.length > 0 && (
                  <div>
                    <strong className="text-[#14334A] block mb-1">Key Strengths</strong>
                    <ul className="space-y-1 text-[#64748B]">
                      {aiSummary.relevant_strengths.map((s, i) => (
                        <li key={i}>• {s}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {aiSummary.missing_information.length > 0 && (
                  <div>
                    <strong className="text-[#836527] block mb-1">Gaps / To Clarify</strong>
                    <ul className="space-y-1 text-[#836527]">
                      {aiSummary.missing_information.map((m, i) => (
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

        {/* 2. Two-Column Portfolio Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          
          {/* Left Column (8 cols): Skills, Completed EduSolve Contributions, Experience, Education */}
          <div className="lg:col-span-8 space-y-6">
            
            {/* Skills & Technologies */}
            <section className="bg-white rounded-3xl border border-[#E5E7EB] p-6 shadow-xs">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-bold uppercase tracking-wider text-[#14334A] flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-[#70A1A8]" />
                  <span>Skills & Competencies</span>
                </h2>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {profile.skills.length === 0 ? (
                  <p className="text-xs text-[#94A3B8]">No skills added yet.</p>
                ) : (
                  profile.skills.map((skill) => <SkillTag key={skill} label={skill} size="md" />)
                )}
              </div>
            </section>

            {/* Platform-Verified Completed EduSolve Contributions (Clearly distinguished from self-reported) */}
            <section className="bg-white rounded-3xl border border-[#E5E7EB] p-6 shadow-xs">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-bold uppercase tracking-wider text-[#14334A] flex items-center gap-2">
                  <Sparkles size={16} className="text-[#836527]" />
                  <span>Verified EduSolve Project Contributions</span>
                </h2>
                <Badge variant="gold" size="sm">
                  Platform Verified
                </Badge>
              </div>

              <p className="text-xs text-[#64748B] mb-4">
                Completed deliverables authenticated by participating non-profit directors.
              </p>

              <div className="space-y-3">
                {profile.completedEduSolveContributions.length === 0 ? (
                  <p className="text-xs text-[#94A3B8]">
                    Completed EduSolve project contributions will appear here once an NPO director verifies deliverables.
                  </p>
                ) : (
                  profile.completedEduSolveContributions.map((contrib, idx) => (
                    <div
                      key={idx}
                      className="p-4 rounded-2xl bg-[#FAF3E5]/60 border border-[#EDD7AE] space-y-1.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="font-bold text-[#14334A] text-sm">
                          {contrib.projectTitle}
                        </h4>
                        <span className="text-[10px] font-bold text-[#836527] bg-white px-2 py-0.5 rounded-full border border-[#EDD7AE]">
                          {contrib.date}
                        </span>
                      </div>

                      <span className="text-[11px] font-semibold text-[#836527] block">
                        Partner: {contrib.organization}
                      </span>

                      <p className="text-[#64748B] leading-relaxed pt-1">
                        {contrib.impactSummary}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </section>

            {/* Relevant Experience */}
            <section className="bg-white rounded-3xl border border-[#E5E7EB] p-6 shadow-xs">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-sm font-bold uppercase tracking-wider text-[#14334A] flex items-center gap-2">
                  <Briefcase size={16} className="text-[#70A1A8]" />
                  <span>Relevant Experience & Civic Roles</span>
                </h2>
              </div>

              <div className="space-y-4">
                {profile.experience.length === 0 ? (
                  <p className="text-xs text-[#94A3B8]">No experience records added yet.</p>
                ) : (
                  profile.experience.map((exp, idx) => {
                    const record = experienceRecords[idx];
                    return (
                      <div key={record?.id ?? idx} className="pb-4 border-b border-[#F1F5F9] last:border-b-0 last:pb-0 text-xs">
                        <div className="flex items-center justify-between mb-0.5 gap-2">
                          <h4 className="font-bold text-sm text-[#14334A]">{exp.role}</h4>
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] text-[#94A3B8]">{exp.period}</span>
                            {isOwnView && record && (
                              <button
                                onClick={() => void handleDeleteExperience(record.id)}
                                title="Remove experience"
                                className="text-[#94A3B8] hover:text-[#B91C1C] cursor-pointer"
                              >
                                <Trash2 size={13} />
                              </button>
                            )}
                          </div>
                        </div>
                        <span className="text-xs font-semibold text-[#70A1A8] block mb-1">
                          {exp.organization}
                        </span>
                        {exp.description && <p className="text-[#64748B] leading-relaxed">{exp.description}</p>}
                      </div>
                    );
                  })
                )}
              </div>
            </section>

            {/* Education & Certifications */}
            <section className="bg-white rounded-3xl border border-[#E5E7EB] p-6 shadow-xs">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-sm font-bold uppercase tracking-wider text-[#14334A] flex items-center gap-2">
                  <School size={16} className="text-[#70A1A8]" />
                  <span>Academic Education & Certifications</span>
                </h2>
              </div>

              <div className="space-y-4 text-xs">
                {profile.education.length === 0 ? (
                  <p className="text-xs text-[#94A3B8] pb-2 border-b border-[#F1F5F9]">
                    No academic institution configured yet. Click Edit Profile above to add yours.
                  </p>
                ) : (
                  profile.education.map((edu, idx) => (
                    <div key={idx} className="pb-3 border-b border-[#F1F5F9]">
                      <h4 className="font-bold text-[#14334A] text-sm">{edu.degree}</h4>
                      <span className="text-xs text-[#64748B] block">{edu.institution} • {edu.period}</span>
                      {edu.honors && <span className="text-[11px] text-[#836527] font-semibold mt-0.5 block">{edu.honors}</span>}
                    </div>
                  ))
                )}

                <div className="pt-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#94A3B8] block mb-2">
                    Certifications:
                  </span>
                  <div className="space-y-2">
                    {profile.certifications.length === 0 ? (
                      <p className="text-xs text-[#94A3B8]">No certifications added yet.</p>
                    ) : (
                      profile.certifications.map((cert, idx) => {
                        const record = certificationRecords[idx];
                        return (
                          <div key={record?.id ?? idx} className="flex items-center justify-between gap-2 text-xs text-[#183047]">
                            <div className="flex items-center gap-2">
                              <Award size={14} className="text-[#70A1A8] shrink-0" />
                              <span><strong>{cert.title}</strong> — {cert.issuer} ({cert.year})</span>
                            </div>
                            {isOwnView && record && (
                              <button
                                onClick={() => void handleDeleteCertification(record.id)}
                                title="Remove certification"
                                className="text-[#94A3B8] hover:text-[#B91C1C] cursor-pointer"
                              >
                                <Trash2 size={13} />
                              </button>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
            </section>

          </div>

          {/* Right Column (4 cols): Portfolio Links, Availability & Preferred Categories */}
          <div className="lg:col-span-4 space-y-6">
            
            {/* Projects & Shared Portfolio Links */}
            <section className="bg-white rounded-3xl border border-[#E5E7EB] p-6 shadow-xs">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#14334A] flex items-center gap-2">
                  <Globe size={15} className="text-[#70A1A8]" />
                  <span>Verified Portfolio Links</span>
                </h3>
              </div>

              <div className="space-y-2">
                {profile.portfolioLinks.length === 0 ? (
                  <p className="text-xs text-[#94A3B8]">No portfolio links added yet.</p>
                ) : (
                  profile.portfolioLinks.map((link, idx) => (
                    <a
                      key={idx}
                      href={link.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-3 rounded-2xl bg-[#FAF9F6] border border-[#E5E7EB] hover:border-[#70A1A8] hover:bg-[#EBF4F5]/40 transition-all flex items-center justify-between text-xs group"
                    >
                      <div className="min-w-0 pr-2">
                        <span className="font-bold text-[#14334A] block truncate">{link.label}</span>
                        <span className="text-[10px] text-[#64748B] truncate block">{link.url}</span>
                      </div>
                      <ExternalLink size={13} className="text-[#94A3B8] group-hover:text-[#14334A] shrink-0" />
                    </a>
                  ))
                )}
              </div>
            </section>

            {/* Availability & Preferred Work Mode */}
            <section className="bg-white rounded-3xl border border-[#E5E7EB] p-6 shadow-xs">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#14334A] flex items-center gap-2">
                  <Clock size={15} className="text-[#70A1A8]" />
                  <span>Availability & Preferences</span>
                </h3>
              </div>

              <div className="space-y-3 text-xs">
                <div className="p-3 bg-[#FAF9F6] rounded-xl border border-[#E5E7EB]">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#94A3B8] block">
                    Weekly Bandwidth
                  </span>
                  <strong className="text-[#14334A] text-xs sm:text-sm block mt-0.5">
                    {profile.availability}
                  </strong>
                </div>

                <div className="p-3 bg-[#FAF9F6] rounded-xl border border-[#E5E7EB]">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#94A3B8] block">
                    Preferred Format
                  </span>
                  <strong className="text-[#14334A] text-xs sm:text-sm block mt-0.5">
                    {profile.preferredWorkMode} Mode
                  </strong>
                </div>
              </div>
            </section>

            {/* Preferred Project Categories */}
            <section className="bg-white rounded-3xl border border-[#E5E7EB] p-6 shadow-xs">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#14334A] mb-3">
                Preferred Cause Categories
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {profile.preferredCategories.map((cat) => (
                  <span
                    key={cat}
                    className="text-xs px-2.5 py-1 rounded-lg bg-[#FAF9F6] text-[#14334A] border border-[#E5E7EB] font-medium"
                  >
                    {cat}
                  </span>
                ))}
              </div>
            </section>

          </div>

        </div>
          </>
        )}

      </div>

      <StudentProfileEditModal
        isOpen={editBioOpen}
        onClose={() => setEditBioOpen(false)}
        editSection={editSection}
        setEditSection={setEditSection}
        isSaving={isSaving}
        tempName={tempName}
        setTempName={setTempName}
        tempInstitution={tempInstitution}
        setTempInstitution={setTempInstitution}
        tempDegree={tempDegree}
        setTempDegree={setTempDegree}
        tempStudyYear={tempStudyYear}
        setTempStudyYear={setTempStudyYear}
        tempBio={tempBio}
        setTempBio={setTempBio}
        onSaveBio={() => void handleSaveBio()}
        newSkillName={newSkillName}
        setNewSkillName={setNewSkillName}
        skillRecords={skillRecords}
        onAddSkill={(e) => void handleAddSkill(e)}
        onDeleteSkill={(id) => void handleDeleteSkill(id)}
        expRole={expRole}
        setExpRole={setExpRole}
        expOrg={expOrg}
        setExpOrg={setExpOrg}
        expStart={expStart}
        setExpStart={setExpStart}
        expEnd={expEnd}
        setExpEnd={setExpEnd}
        expCurrent={expCurrent}
        setExpCurrent={setExpCurrent}
        expDesc={expDesc}
        setExpDesc={setExpDesc}
        onAddExperience={(e) => void handleAddExperience(e)}
        certTitle={certTitle}
        setCertTitle={setCertTitle}
        certIssuer={certIssuer}
        setCertIssuer={setCertIssuer}
        certDate={certDate}
        setCertDate={setCertDate}
        onAddCertification={(e) => void handleAddCertification(e)}
        portfolioTitle={portfolioTitle}
        setPortfolioTitle={setPortfolioTitle}
        portfolioUrl={portfolioUrl}
        setPortfolioUrl={setPortfolioUrl}
        editingPortfolioId={editingPortfolioId}
        setEditingPortfolioId={setEditingPortfolioId}
        portfolioRecords={portfolioRecords}
        onSavePortfolio={(e) => void handleSavePortfolio(e)}
        onDeletePortfolio={(id) => void handleDeletePortfolio(id)}
        tempAvailabilityHours={tempAvailabilityHours}
        setTempAvailabilityHours={setTempAvailabilityHours}
        tempWorkMode={tempWorkMode}
        setTempWorkMode={setTempWorkMode}
        onSaveAvailability={() => void handleSaveAvailability()}
      />

      {/* Privacy Settings Modal */}
      <Modal
        isOpen={privacySettingsOpen}
        onClose={() => setPrivacySettingsOpen(false)}
        title="Privacy & Data Shielding"
        description="EduSolve enforces strict student safety protocols."
        maxWidth="md"
      >
        <div className="text-left -mt-2 space-y-4 text-xs text-[#64748B]">
          <div className="bg-[#FAF9F6] p-4 rounded-xl border border-[#E5E7EB] space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[#14334A]">Personal Phone & Address:</span>
              <span className="text-[#16A34A] font-bold">Always Hidden</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[#14334A]">University Email:</span>
              <span className="text-[#14334A]">Visible only upon application</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[#14334A]">Portfolio Links:</span>
              <span className="text-[#14334A]">Public to verified NPOs</span>
            </div>
          </div>
          <p>
            Your private academic grades and student ID documents are stored securely and never published publicly.
          </p>
          <div className="flex justify-end pt-2 border-t border-[#E5E7EB]">
            <Button variant="primary" size="sm" onClick={() => setPrivacySettingsOpen(false)}>
              Acknowledge
            </Button>
          </div>
        </div>
      </Modal>

    </div>
  );
}
