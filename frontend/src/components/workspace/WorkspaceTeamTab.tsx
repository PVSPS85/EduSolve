import React, { useEffect, useState } from 'react';
import { WorkspaceTeamInvitation, WorkspaceTeamMember } from '../../types';
import { workspaceService } from '../../services/workspaceService';
import Button from '../ui/Button';
import Badge from '../ui/Badge';
import SkillTag from '../ui/SkillTag';
import Modal from '../ui/Modal';
import {
  Users,
  ShieldCheck,
  CheckCircle2,
  MessageSquare,
  ExternalLink,
  Plus,
  School,
  Building2,
  CheckSquare,
  UserCheck,
  Clock,
  X,
} from "../ui/icons";

export interface WorkspaceTeamTabProps {
  workspaceId: string;
  team: WorkspaceTeamMember[];
  userRole: 'student' | 'ngo';
  onOpenProfile: (member: WorkspaceTeamMember) => void;
  onOpenChat: () => void;
  onAddMember?: (member: WorkspaceTeamMember) => void;
  invitations: WorkspaceTeamInvitation[];
  onInvitationChange: (invitation: WorkspaceTeamInvitation) => Promise<void> | void;
}

interface InvitableStudent {
  id: string;
  name: string;
  avatar: string;
  affiliation: string;
}

const DEFAULT_STUDENT_AVATAR =
  'https://images.unsplash.com/photo-1534528741775-53994a69daeb?crop=entropy&cs=tinysrgb&fit=crop&w=120&h=120';

export default function WorkspaceTeamTab({
  workspaceId,
  team,
  userRole,
  onOpenProfile,
  onOpenChat,
  invitations,
  onInvitationChange,
}: WorkspaceTeamTabProps) {
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [eligibleStudents, setEligibleStudents] = useState<InvitableStudent[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [selectedStudents, setSelectedStudents] = useState<InvitableStudent[]>([]);
  const [invitationMessage, setInvitationMessage] = useState('');
  const [isSendingInvite, setIsSendingInvite] = useState(false);

  const isStudent = userRole === 'student';

  useEffect(() => {
    if (!inviteModalOpen || !workspaceId) return;
    let active = true;
    setSearching(true);
    setSearchError(null);
    workspaceService
      .searchInvitableStudents(workspaceId, searchQuery)
      .then((rows) => {
        if (!active) return;
        const activeMemberIds = new Set(team.map((m) => m.id));
        const openInviteIds = new Set(
          invitations
            .filter((inv) => ['Pending', 'Accepted', 'Approval Pending'].includes(inv.status))
            .map((inv) => inv.student.id),
        );
        const mapped: InvitableStudent[] = rows
          .filter((r) => !activeMemberIds.has(r.user_id) && !openInviteIds.has(r.user_id))
          .map((r) => ({
            id: r.user_id,
            name: r.display_name,
            avatar: r.avatar_path || DEFAULT_STUDENT_AVATAR,
            affiliation:
              [r.institution, r.degree_program].filter(Boolean).join(' · ') ||
              'Professional Volunteer',
          }));
        setEligibleStudents(mapped);
      })
      .catch((err) => {
        if (!active) return;
        setSearchError(err instanceof Error ? err.message : 'Unable to search professionals.');
        setEligibleStudents([]);
      })
      .finally(() => {
        if (active) setSearching(false);
      });
    return () => {
      active = false;
    };
  }, [inviteModalOpen, workspaceId, searchQuery, team, invitations]);

  const toggleStudentSelection = (student: InvitableStudent) => {
    setSearchError(null);
    setSelectedStudents((prev) => {
      const exists = prev.some((s) => s.id === student.id);
      if (exists) {
        return prev.filter((s) => s.id !== student.id);
      }
      return [...prev, student];
    });
  };

  const handleInviteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSendingInvite) return;
    if (selectedStudents.length === 0) {
      setSearchError('Please select at least one professional to invite.');
      return;
    }
    setIsSendingInvite(true);
    setSearchError(null);

    const failed: { student: InvitableStudent; reason: string }[] = [];
    for (const student of selectedStudents) {
      try {
        await onInvitationChange({
          id: `pending-${student.id}`,
          student,
          invitedBy: 'You',
          message: invitationMessage.trim() || undefined,
          status: 'Pending',
        });
      } catch (err) {
        failed.push({
          student,
          reason: err instanceof Error ? err.message : 'Failed to send invitation.',
        });
      }
    }

    setIsSendingInvite(false);
    if (failed.length === 0) {
      setSelectedStudents([]);
      setInvitationMessage('');
      setInviteModalOpen(false);
    } else {
      setSelectedStudents(failed.map((f) => f.student));
      setSearchError(
        `${failed.length} invitation(s) could not be sent: ${failed
          .map((f) => `${f.student.name} (${f.reason})`)
          .join('; ')}`,
      );
    }
  };

  const updateInvitation = (
    invitation: WorkspaceTeamInvitation,
    status: WorkspaceTeamInvitation['status'],
  ) => {
    void onInvitationChange({ ...invitation, status });
  };

  return (
    <div className="space-y-6 text-left py-6">
      
      {/* 1. Top Controls Bar */}
      <div className="bg-white rounded-3xl border border-[#E5E7EB] p-4 sm:p-5 shadow-xs flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Users size={16} className="text-[#70A1A8]" />
            <h3 className="font-bold text-sm text-[#14334A] uppercase tracking-wider">
              Approved Team Members ({team.length})
            </h3>
          </div>
          <span className="text-xs text-[#64748B] mt-0.5 block">
            Approved collaborative squad between non-profit leadership and professional specialists.
          </span>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            variant="outline-subtle"
            size="sm"
            onClick={onOpenChat}
            leftIcon={<MessageSquare size={14} className="text-[#70A1A8]" />}
            className="text-xs"
          >
            Team Chat
          </Button>

          {!isStudent && (
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                setSearchError(null);
                setInviteModalOpen(true);
              }}
              leftIcon={<Plus size={14} />}
              className="text-xs shadow-xs"
            >
              Add Team Members
            </Button>
          )}
        </div>
      </div>

      {/* Private Workspace Notice */}
      <div className="bg-[#FAF3E5] border border-[#EDD7AE] rounded-2xl p-3 px-4 flex items-center justify-between text-xs text-[#836527]">
        <div className="flex items-center gap-2">
          <ShieldCheck size={16} className="text-[#836527] shrink-0" />
          <span>
            <strong>Private Workspace Access:</strong> Only approved professional team members and authorized NPO coordinators have access to this workspace.
          </span>
        </div>
        <span className="text-[10px] uppercase font-bold text-[#836527] hidden sm:inline">
          Restricted Access
        </span>
      </div>

      {invitations.length > 0 && (
        <div className="bg-white rounded-3xl border border-[#E5E7EB] p-5 sm:p-6 shadow-xs space-y-4">
          <div>
            <h3 className="font-bold text-sm text-[#14334A] uppercase tracking-wider">
              Team Invitations ({invitations.length})
            </h3>
            <p className="text-xs text-[#64748B] mt-1">
              Invited professionals cannot access private workspace content until NPO approval.
            </p>
          </div>
          <div className="space-y-3">
            {invitations.map((invitation) => (
              <div
                key={invitation.id}
                className="bg-[#FAF9F6] border border-[#E5E7EB] rounded-2xl p-4 flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between"
              >
                <div className="flex items-center gap-3">
                  <img
                    src={invitation.student.avatar}
                    alt={invitation.student.name}
                    className="w-11 h-11 rounded-xl object-cover"
                  />
                  <div>
                    <strong className="text-sm text-[#14334A] block">
                      {invitation.student.name}
                    </strong>
                    <span className="text-[11px] text-[#64748B]">
                      {invitation.student.affiliation}
                    </span>
                    <span className="text-[10px] text-[#836527] font-bold block mt-1">
                      {invitation.status}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {isStudent && invitation.status === 'Pending' && (
                    <>
                      <Button
                        variant="outline-subtle"
                        size="sm"
                        onClick={() => updateInvitation(invitation, 'Declined')}
                      >
                        Decline
                      </Button>
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => updateInvitation(invitation, 'Accepted')}
                      >
                        Accept
                      </Button>
                    </>
                  )}
                  {isStudent && invitation.status === 'Accepted' && (
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => updateInvitation(invitation, 'Approval Pending')}
                    >
                      Send for NPO Approval
                    </Button>
                  )}
                  {!isStudent && invitation.status === 'Approval Pending' && (
                    <>
                      <Button
                        variant="outline-subtle"
                        size="sm"
                        onClick={() => updateInvitation(invitation, 'Rejected')}
                      >
                        Reject
                      </Button>
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => updateInvitation(invitation, 'Approved')}
                      >
                        Approve Member
                      </Button>
                    </>
                  )}
                  {invitation.status === 'Pending' && !isStudent && (
                    <span className="inline-flex items-center gap-1.5 text-[11px] text-[#64748B]">
                      <Clock size={13} />
                      Awaiting student response
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 2. Team Member Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {team.map((member) => (
          <div
            key={member.id}
            className="bg-white rounded-3xl border border-[#E5E7EB] p-5 sm:p-6 shadow-[0_4px_24px_rgba(20,51,74,0.04)] space-y-4 hover:border-[#70A1A8] transition-all flex flex-col justify-between"
          >
            <div>
              {/* Member Top Bar */}
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3.5">
                  <img
                    src={member.avatar}
                    alt={member.name}
                    className="w-13 h-13 rounded-2xl object-cover border border-[#E5E7EB] shadow-xs shrink-0"
                  />
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className="font-bold text-sm sm:text-base text-[#14334A] leading-tight">
                        {member.name}
                      </h4>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                          member.isNgoLead
                            ? 'bg-[#FAF3E5] text-[#836527] border-[#EDD7AE]'
                            : 'bg-[#EBF4F5] text-[#1E4663] border-[#70A1A8]/40'
                        }`}
                      >
                        {member.isNgoLead ? 'NPO Project Lead' : 'Professional Specialist'}
                      </span>
                    </div>

                    <span className="text-xs text-[#70A1A8] font-semibold block mt-0.5">
                      {member.role}
                    </span>

                    <span className="text-[11px] text-[#64748B] flex items-center gap-1 mt-0.5">
                      {member.isNgoLead ? <Building2 size={11} /> : <School size={11} />}
                      <span>{member.affiliation}</span>
                    </span>
                  </div>
                </div>
              </div>

              {/* Contribution Summary */}
              <p className="text-xs text-[#183047] leading-relaxed mt-3 bg-[#FAF9F6] p-3 rounded-2xl border border-[#E5E7EB]">
                {member.contributionSummary}
              </p>

              {/* Skills Tags */}
              <div className="pt-3">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#94A3B8] block mb-1.5">
                  Designated Skills
                </span>
                <div className="flex flex-wrap gap-1">
                  {member.skills.map((skill) => (
                    <SkillTag key={skill} label={skill} size="sm" />
                  ))}
                </div>
              </div>
            </div>

            {/* Bottom Actions: View Profile & Direct Message */}
            <div className="pt-3 border-t border-[#F1F5F9] flex items-center justify-between text-xs">
              <span className="text-[11px] text-[#64748B]">
                Tasks: <strong>{member.assignedTasksCount}</strong> assigned
              </span>

              <div className="flex items-center gap-2">
                <Button
                  variant="outline-subtle"
                  size="sm"
                  onClick={() => onOpenProfile(member)}
                  rightIcon={<ExternalLink size={12} />}
                  className="text-xs"
                >
                  EduSolve Profile
                </Button>

                <Button
                  variant="primary"
                  size="sm"
                  onClick={onOpenChat}
                  leftIcon={<MessageSquare size={12} />}
                  className="text-xs"
                >
                  Message
                </Button>
              </div>
            </div>

          </div>
        ))}
      </div>

      {/* 3. Add Team Members Modal */}
      <Modal
        isOpen={inviteModalOpen}
        onClose={() => {
          if (isSendingInvite) return;
          setInviteModalOpen(false);
          setSearchError(null);
        }}
        title="Add Team Members"
        description="Search and select one or more eligible professionals to invite. Workspace access remains locked until invitation acceptance."
        maxWidth="md"
      >
        <form onSubmit={(e) => void handleInviteSubmit(e)} className="space-y-4 text-left -mt-2 text-xs">
          {searchError && (
            <div
              role="alert"
              className="p-3 bg-[#FEF2F2] border border-[#FCA5A5] rounded-xl text-xs text-[#991B1B]"
            >
              {searchError}
            </div>
          )}

          <div>
            <label className="font-semibold text-[#14334A] block mb-1">
              Search Existing EduSolve Professionals
            </label>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by name, institution, or degree..."
              className="w-full bg-[#FAF9F6] text-xs sm:text-sm text-[#183047] p-2.5 rounded-xl border border-[#E5E7EB] focus:border-[#70A1A8] outline-none"
            />
          </div>

          {selectedStudents.length > 0 && (
            <div className="space-y-1.5">
              <span className="font-semibold text-[#14334A] block">
                Selected Professionals ({selectedStudents.length})
              </span>
              <div className="flex flex-wrap gap-1.5">
                {selectedStudents.map((student) => (
                  <span
                    key={student.id}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#EBF4F5] text-[#14334A] border border-[#70A1A8]/40 text-[11px] font-semibold"
                  >
                    <span>{student.name}</span>
                    <button
                      type="button"
                      disabled={isSendingInvite}
                      onClick={() => toggleStudentSelection(student)}
                      aria-label={`Remove ${student.name}`}
                      className="text-[#64748B] hover:text-[#991B1B] cursor-pointer"
                    >
                      <X size={12} />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          )}

          <div>
            <label className="font-semibold text-[#14334A] block mb-1">
              Select Eligible Professionals
            </label>
            {searching ? (
              <div className="p-3 bg-[#FAF9F6] rounded-xl border border-[#E5E7EB] text-[#64748B]">
                Searching eligible professionals...
              </div>
            ) : eligibleStudents.length === 0 ? (
              <div className="p-3 bg-[#FAF9F6] rounded-xl border border-[#E5E7EB] text-[#64748B]">
                No eligible professionals found matching your search.
              </div>
            ) : (
              <div className="max-h-52 overflow-y-auto space-y-1.5 pr-1">
                {eligibleStudents.map((student) => {
                  const isSelected = selectedStudents.some((s) => s.id === student.id);
                  return (
                    <label
                      key={student.id}
                      className={`flex items-center gap-3 p-2.5 rounded-xl border cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-[#EBF4F5] border-[#70A1A8]'
                          : 'bg-[#FAF9F6] border-[#E5E7EB] hover:border-[#70A1A8]/60'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={isSelected}
                        disabled={isSendingInvite}
                        onChange={() => toggleStudentSelection(student)}
                        className="rounded border-[#CBD5E1] text-[#14334A] focus:ring-[#70A1A8]"
                      />
                      <img
                        src={student.avatar}
                        alt={student.name}
                        className="w-8 h-8 rounded-lg object-cover border border-[#E5E7EB] shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <strong className="block text-xs text-[#14334A] truncate">
                          {student.name}
                        </strong>
                        <span className="block text-[11px] text-[#64748B] truncate">
                          {student.affiliation}
                        </span>
                      </div>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          <div>
            <label className="font-semibold text-[#14334A] block mb-1">
              Optional Invitation Message
            </label>
            <textarea
              rows={3}
              value={invitationMessage}
              disabled={isSendingInvite}
              onChange={(e) => setInvitationMessage(e.target.value)}
              placeholder="Explain the role and why their skills would help the project..."
              className="w-full bg-[#FAF9F6] text-xs text-[#183047] p-2.5 rounded-xl border border-[#E5E7EB] focus:border-[#70A1A8] outline-none"
            />
          </div>

          <div className="pt-3 border-t border-[#E5E7EB] flex justify-end gap-2">
            <Button
              variant="outline-subtle"
              size="sm"
              type="button"
              disabled={isSendingInvite}
              onClick={() => setInviteModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              type="submit"
              disabled={isSendingInvite || searching || selectedStudents.length === 0}
            >
              {isSendingInvite
                ? 'Sending...'
                : selectedStudents.length > 1
                  ? `Send ${selectedStudents.length} Invitations`
                  : 'Send Invitation'}
            </Button>
          </div>
        </form>
      </Modal>

    </div>
  );
}
