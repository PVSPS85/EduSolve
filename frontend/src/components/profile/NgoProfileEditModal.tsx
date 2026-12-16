import React from 'react';
import Button from '../ui/Button';
import Modal from '../ui/Modal';

export interface NgoProfileEditModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
  isSaving: boolean;
  saveError: string | null;
  formDisplayName: string;
  setFormDisplayName: (val: string) => void;
  formMission: string;
  setFormMission: (val: string) => void;
  formDescription: string;
  setFormDescription: (val: string) => void;
  formFocusAreas: string;
  setFormFocusAreas: (val: string) => void;
  formCity: string;
  setFormCity: (val: string) => void;
  formRegion: string;
  setFormRegion: (val: string) => void;
  formWebsite: string;
  setFormWebsite: (val: string) => void;
  formContactEmail: string;
  setFormContactEmail: (val: string) => void;
}

export default function NgoProfileEditModal({
  isOpen,
  onClose,
  onSubmit,
  isSaving,
  saveError,
  formDisplayName,
  setFormDisplayName,
  formMission,
  setFormMission,
  formDescription,
  setFormDescription,
  formFocusAreas,
  setFormFocusAreas,
  formCity,
  setFormCity,
  formRegion,
  setFormRegion,
  formWebsite,
  setFormWebsite,
  formContactEmail,
  setFormContactEmail,
}: NgoProfileEditModalProps) {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Edit Organization Profile"
      description="Update public organization details visible to professionals."
      maxWidth="md"
    >
      <form onSubmit={onSubmit} className="text-left -mt-2 space-y-3">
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
          <Button type="button" variant="outline-subtle" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" size="sm" disabled={isSaving}>
            {isSaving ? 'Saving...' : 'Save Changes'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
