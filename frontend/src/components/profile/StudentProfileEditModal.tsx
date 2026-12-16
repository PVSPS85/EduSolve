import React from 'react';
import Button from '../ui/Button';
import Modal from '../ui/Modal';
import { Trash2 } from '../ui/icons';
import { StudentSkillRecord, StudentPortfolioRecord } from '../../services/profileService';

export type StudentEditSection =
  | 'personal'
  | 'skills'
  | 'experience'
  | 'portfolio'
  | 'availability';

export interface StudentProfileEditModalProps {
  isOpen: boolean;
  onClose: () => void;
  editSection: StudentEditSection;
  setEditSection: (section: StudentEditSection) => void;
  isSaving: boolean;
  // Personal & Academic
  tempName: string;
  setTempName: (val: string) => void;
  tempInstitution: string;
  setTempInstitution: (val: string) => void;
  tempDegree: string;
  setTempDegree: (val: string) => void;
  tempStudyYear: number;
  setTempStudyYear: (val: number) => void;
  tempBio: string;
  setTempBio: (val: string) => void;
  onSaveBio: () => void;
  // Skills
  newSkillName: string;
  setNewSkillName: (val: string) => void;
  skillRecords: StudentSkillRecord[];
  onAddSkill: (e: React.FormEvent) => void;
  onDeleteSkill: (skillId: string) => void;
  // Experience & Certs
  expRole: string;
  setExpRole: (val: string) => void;
  expOrg: string;
  setExpOrg: (val: string) => void;
  expStart: string;
  setExpStart: (val: string) => void;
  expEnd: string;
  setExpEnd: (val: string) => void;
  expCurrent: boolean;
  setExpCurrent: (val: boolean) => void;
  expDesc: string;
  setExpDesc: (val: string) => void;
  onAddExperience: (e: React.FormEvent) => void;
  certTitle: string;
  setCertTitle: (val: string) => void;
  certIssuer: string;
  setCertIssuer: (val: string) => void;
  certDate: string;
  setCertDate: (val: string) => void;
  onAddCertification: (e: React.FormEvent) => void;
  // Portfolio
  portfolioTitle: string;
  setPortfolioTitle: (val: string) => void;
  portfolioUrl: string;
  setPortfolioUrl: (val: string) => void;
  editingPortfolioId: string | null;
  setEditingPortfolioId: (id: string | null) => void;
  portfolioRecords: StudentPortfolioRecord[];
  onSavePortfolio: (e: React.FormEvent) => void;
  onDeletePortfolio: (id: string) => void;
  // Availability
  tempAvailabilityHours: string;
  setTempAvailabilityHours: (val: string) => void;
  tempWorkMode: 'Remote' | 'Hybrid' | 'In-Person' | 'Flexible';
  setTempWorkMode: (val: 'Remote' | 'Hybrid' | 'In-Person' | 'Flexible') => void;
  onSaveAvailability: () => void;
}

export default function StudentProfileEditModal({
  isOpen,
  onClose,
  editSection,
  setEditSection,
  isSaving,
  tempName,
  setTempName,
  tempInstitution,
  setTempInstitution,
  tempDegree,
  setTempDegree,
  tempStudyYear,
  setTempStudyYear,
  tempBio,
  setTempBio,
  onSaveBio,
  newSkillName,
  setNewSkillName,
  skillRecords,
  onAddSkill,
  onDeleteSkill,
  expRole,
  setExpRole,
  expOrg,
  setExpOrg,
  expStart,
  setExpStart,
  expEnd,
  setExpEnd,
  expCurrent,
  setExpCurrent,
  expDesc,
  setExpDesc,
  onAddExperience,
  certTitle,
  setCertTitle,
  certIssuer,
  setCertIssuer,
  certDate,
  setCertDate,
  onAddCertification,
  portfolioTitle,
  setPortfolioTitle,
  portfolioUrl,
  setPortfolioUrl,
  editingPortfolioId,
  setEditingPortfolioId,
  portfolioRecords,
  onSavePortfolio,
  onDeletePortfolio,
  tempAvailabilityHours,
  setTempAvailabilityHours,
  tempWorkMode,
  setTempWorkMode,
  onSaveAvailability,
}: StudentProfileEditModalProps) {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Edit Professional Profile"
      description="Update your personal, academic, skills, experience, portfolio, and availability details."
      maxWidth="lg"
    >
      <div className="text-left -mt-2 space-y-4">
        <div
          className="flex flex-wrap gap-1.5 pb-3 border-b border-[#E5E7EB]"
          role="tablist"
          aria-label="Profile editing sections"
        >
          {[
            { id: 'personal' as const, label: 'Personal & Academic' },
            { id: 'skills' as const, label: 'Skills' },
            { id: 'experience' as const, label: 'Experience & Certs' },
            { id: 'portfolio' as const, label: 'Portfolio Links' },
            { id: 'availability' as const, label: 'Availability' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={editSection === tab.id}
              onClick={() => setEditSection(tab.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                editSection === tab.id
                  ? 'bg-[#14334A] text-white'
                  : 'bg-[#FAF9F6] text-[#64748B] hover:text-[#14334A] border border-[#E5E7EB]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {editSection === 'personal' && (
          <div className="space-y-3">
            <div>
              <label className="text-xs font-semibold text-[#14334A] block mb-1">Full Name</label>
              <input
                type="text"
                value={tempName}
                onChange={(e) => setTempName(e.target.value)}
                className="w-full bg-[#FAF9F6] text-xs text-[#183047] p-2.5 rounded-xl border border-[#E5E7EB] focus:border-[#70A1A8] outline-none"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-[#14334A] block mb-1">Institution</label>
                <input
                  type="text"
                  value={tempInstitution}
                  onChange={(e) => setTempInstitution(e.target.value)}
                  className="w-full bg-[#FAF9F6] text-xs text-[#183047] p-2.5 rounded-xl border border-[#E5E7EB] focus:border-[#70A1A8] outline-none"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-[#14334A] block mb-1">Degree / Major</label>
                <input
                  type="text"
                  value={tempDegree}
                  onChange={(e) => setTempDegree(e.target.value)}
                  className="w-full bg-[#FAF9F6] text-xs text-[#183047] p-2.5 rounded-xl border border-[#E5E7EB] focus:border-[#70A1A8] outline-none"
                />
              </div>
            </div>
            <div>
              <label className="text-xs font-semibold text-[#14334A] block mb-1">Study Year (1-12)</label>
              <input
                type="number"
                min={1}
                max={12}
                value={tempStudyYear}
                onChange={(e) => setTempStudyYear(Number(e.target.value) || 1)}
                className="w-full bg-[#FAF9F6] text-xs text-[#183047] p-2.5 rounded-xl border border-[#E5E7EB] focus:border-[#70A1A8] outline-none"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-[#14334A] block mb-1">Biography</label>
              <textarea
                rows={4}
                value={tempBio}
                onChange={(e) => setTempBio(e.target.value)}
                className="w-full bg-[#FAF9F6] text-xs sm:text-sm text-[#183047] p-3 rounded-xl border border-[#E5E7EB] focus:border-[#70A1A8] outline-none"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-[#E5E7EB]">
              <Button variant="outline-subtle" size="sm" onClick={onClose}>
                Cancel
              </Button>
              <Button variant="primary" size="sm" onClick={onSaveBio} disabled={isSaving}>
                {isSaving ? 'Saving...' : 'Save Personal & Academic'}
              </Button>
            </div>
          </div>
        )}

        {editSection === 'skills' && (
          <div className="space-y-4">
            <form onSubmit={onAddSkill} className="flex gap-2">
              <input
                type="text"
                placeholder="e.g., React, Python, Field Research"
                value={newSkillName}
                onChange={(e) => setNewSkillName(e.target.value)}
                className="flex-1 bg-[#FAF9F6] text-xs text-[#183047] p-2.5 rounded-xl border border-[#E5E7EB] focus:border-[#70A1A8] outline-none"
              />
              <Button type="submit" variant="primary" size="sm" disabled={isSaving || !newSkillName.trim()}>
                Add Skill
              </Button>
            </form>

            <div className="flex flex-wrap gap-2">
              {skillRecords.length === 0 ? (
                <p className="text-xs text-[#94A3B8]">No skills yet.</p>
              ) : (
                skillRecords.map((sk) => (
                  <span
                    key={sk.id}
                    className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full bg-[#EBF4F5] text-[#14334A] border border-[#70A1A8]/30 font-medium"
                  >
                    <span>{sk.skill_name}</span>
                    <button
                      type="button"
                      onClick={() => onDeleteSkill(sk.id)}
                      className="text-[#64748B] hover:text-[#B91C1C] cursor-pointer"
                      title="Remove skill"
                    >
                      <Trash2 size={12} />
                    </button>
                  </span>
                ))
              )}
            </div>
          </div>
        )}

        {editSection === 'experience' && (
          <div className="space-y-6 max-h-[60vh] overflow-y-auto pr-1">
            <form onSubmit={onAddExperience} className="space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#14334A]">Add Experience</h4>
              <input
                type="text"
                required
                placeholder="Role Title"
                value={expRole}
                onChange={(e) => setExpRole(e.target.value)}
                className="w-full bg-[#FAF9F6] text-xs text-[#183047] p-2.5 rounded-xl border border-[#E5E7EB] focus:border-[#70A1A8] outline-none"
              />
              <input
                type="text"
                required
                placeholder="Organization or Project"
                value={expOrg}
                onChange={(e) => setExpOrg(e.target.value)}
                className="w-full bg-[#FAF9F6] text-xs text-[#183047] p-2.5 rounded-xl border border-[#E5E7EB] focus:border-[#70A1A8] outline-none"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="date"
                  value={expStart}
                  onChange={(e) => setExpStart(e.target.value)}
                  className="w-full bg-[#FAF9F6] text-xs text-[#183047] p-2.5 rounded-xl border border-[#E5E7EB] focus:border-[#70A1A8] outline-none"
                />
                <input
                  type="date"
                  disabled={expCurrent}
                  value={expEnd}
                  onChange={(e) => setExpEnd(e.target.value)}
                  className="w-full bg-[#FAF9F6] text-xs text-[#183047] p-2.5 rounded-xl border border-[#E5E7EB] focus:border-[#70A1A8] outline-none disabled:opacity-50"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-[#14334A]">
                <input
                  type="checkbox"
                  checked={expCurrent}
                  onChange={(e) => setExpCurrent(e.target.checked)}
                />
                <span>I currently work here</span>
              </label>
              <textarea
                rows={2}
                placeholder="Description of impact and deliverables..."
                value={expDesc}
                onChange={(e) => setExpDesc(e.target.value)}
                className="w-full bg-[#FAF9F6] text-xs text-[#183047] p-2.5 rounded-xl border border-[#E5E7EB] focus:border-[#70A1A8] outline-none"
              />
              <div className="flex justify-end">
                <Button type="submit" variant="primary" size="sm" disabled={isSaving}>
                  {isSaving ? 'Adding...' : 'Add Experience'}
                </Button>
              </div>
            </form>

            <form onSubmit={onAddCertification} className="space-y-3 pt-4 border-t border-[#E5E7EB]">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#14334A]">Add Certification</h4>
              <input
                type="text"
                required
                placeholder="Certification Title"
                value={certTitle}
                onChange={(e) => setCertTitle(e.target.value)}
                className="w-full bg-[#FAF9F6] text-xs text-[#183047] p-2.5 rounded-xl border border-[#E5E7EB] focus:border-[#70A1A8] outline-none"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  placeholder="Issuer (e.g., Coursera, AWS)"
                  value={certIssuer}
                  onChange={(e) => setCertIssuer(e.target.value)}
                  className="w-full bg-[#FAF9F6] text-xs text-[#183047] p-2.5 rounded-xl border border-[#E5E7EB] focus:border-[#70A1A8] outline-none"
                />
                <input
                  type="date"
                  value={certDate}
                  onChange={(e) => setCertDate(e.target.value)}
                  className="w-full bg-[#FAF9F6] text-xs text-[#183047] p-2.5 rounded-xl border border-[#E5E7EB] focus:border-[#70A1A8] outline-none"
                />
              </div>
              <div className="flex justify-end">
                <Button type="submit" variant="primary" size="sm" disabled={isSaving}>
                  {isSaving ? 'Adding...' : 'Add Certification'}
                </Button>
              </div>
            </form>
          </div>
        )}

        {editSection === 'portfolio' && (
          <div className="space-y-4">
            <form onSubmit={onSavePortfolio} className="space-y-2.5">
              <input
                type="text"
                placeholder="Title (e.g., GitHub Repositories)"
                value={portfolioTitle}
                onChange={(e) => setPortfolioTitle(e.target.value)}
                className="w-full bg-[#FAF9F6] text-xs text-[#183047] p-2.5 rounded-xl border border-[#E5E7EB] focus:border-[#70A1A8] outline-none"
              />
              <input
                type="url"
                placeholder="https://..."
                value={portfolioUrl}
                onChange={(e) => setPortfolioUrl(e.target.value)}
                className="w-full bg-[#FAF9F6] text-xs text-[#183047] p-2.5 rounded-xl border border-[#E5E7EB] focus:border-[#70A1A8] outline-none"
              />
              <div className="flex justify-end gap-2">
                {editingPortfolioId && (
                  <Button
                    type="button"
                    variant="outline-subtle"
                    size="sm"
                    onClick={() => {
                      setEditingPortfolioId(null);
                      setPortfolioTitle('');
                      setPortfolioUrl('');
                    }}
                  >
                    Cancel Edit
                  </Button>
                )}
                <Button type="submit" variant="primary" size="sm" disabled={isSaving}>
                  {editingPortfolioId ? 'Update Link' : 'Add Link'}
                </Button>
              </div>
            </form>

            <div className="space-y-2 pt-2 border-t border-[#E5E7EB]">
              {portfolioRecords.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#FAF9F6] border border-[#E5E7EB] text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-[#14334A] truncate">{item.title}</div>
                    <div className="text-[11px] text-[#64748B] truncate">{item.url}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingPortfolioId(item.id);
                        setPortfolioTitle(item.title);
                        setPortfolioUrl(item.url);
                      }}
                      className="text-[#70A1A8] hover:underline font-semibold cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeletePortfolio(item.id)}
                      className="text-[#94A3B8] hover:text-[#B91C1C] cursor-pointer"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {editSection === 'availability' && (
          <div className="space-y-4">
            <div>
              <label className="text-xs font-semibold text-[#14334A] block mb-1">
                Weekly Hours Available (0–80)
              </label>
              <input
                type="number"
                min={0}
                max={80}
                value={tempAvailabilityHours}
                onChange={(e) => setTempAvailabilityHours(e.target.value)}
                className="w-full bg-[#FAF9F6] text-xs text-[#183047] p-2.5 rounded-xl border border-[#E5E7EB] focus:border-[#70A1A8] outline-none"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-[#14334A] block mb-1">
                Preferred Format
              </label>
              <select
                value={tempWorkMode}
                onChange={(e) => setTempWorkMode(e.target.value as 'Remote' | 'Hybrid' | 'In-Person' | 'Flexible')}
                className="w-full bg-[#FAF9F6] text-xs text-[#183047] p-2.5 rounded-xl border border-[#E5E7EB] focus:border-[#70A1A8] outline-none"
              >
                <option value="Remote">Remote</option>
                <option value="Hybrid">Hybrid</option>
                <option value="In-Person">In-Person</option>
                <option value="Flexible">Flexible</option>
              </select>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#E5E7EB]">
              <Button variant="outline-subtle" size="sm" onClick={onClose}>
                Cancel
              </Button>
              <Button variant="primary" size="sm" onClick={onSaveAvailability} disabled={isSaving}>
                {isSaving ? 'Saving...' : 'Save Availability'}
              </Button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
