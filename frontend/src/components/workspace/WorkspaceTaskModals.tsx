import React from 'react';
import { TaskStatus, WorkspaceTask, WorkspaceTeamMember } from '../../types';
import Button from '../ui/Button';
import Modal from '../ui/Modal';
import { Calendar, CheckCircle2, Edit } from '../ui/icons';

export interface WorkspaceTaskModalsProps {
  teamMembers: WorkspaceTeamMember[];
  isStudent: boolean;
  statusBadge: (status: TaskStatus) => React.ReactNode;
  // Add Task Modal
  addTaskModalOpen: boolean;
  setAddTaskModalOpen: (open: boolean) => void;
  newTitle: string;
  setNewTitle: (val: string) => void;
  newDescription: string;
  setNewDescription: (val: string) => void;
  newAssigneeId: string;
  setNewAssigneeId: (val: string) => void;
  newDeadline: string;
  setNewDeadline: (val: string) => void;
  newStatus: TaskStatus;
  setNewStatus: (val: TaskStatus) => void;
  newPriority: 'high' | 'medium' | 'low';
  setNewPriority: (val: 'high' | 'medium' | 'low') => void;
  onCreateTaskSubmit: (e: React.FormEvent) => void;
  // Edit Task Modal
  editingTask: WorkspaceTask | null;
  setEditingTask: React.Dispatch<React.SetStateAction<WorkspaceTask | null>>;
  onEditTaskSubmit: (e: React.FormEvent) => void;
  // Details Modal
  detailsTask: WorkspaceTask | null;
  setDetailsTask: React.Dispatch<React.SetStateAction<WorkspaceTask | null>>;
  completionNoteInput: string;
  setCompletionNoteInput: (val: string) => void;
  onAddCompletionNote: () => void;
}

export default function WorkspaceTaskModals({
  teamMembers,
  isStudent,
  statusBadge,
  addTaskModalOpen,
  setAddTaskModalOpen,
  newTitle,
  setNewTitle,
  newDescription,
  setNewDescription,
  newAssigneeId,
  setNewAssigneeId,
  newDeadline,
  setNewDeadline,
  newStatus,
  setNewStatus,
  newPriority,
  setNewPriority,
  onCreateTaskSubmit,
  editingTask,
  setEditingTask,
  onEditTaskSubmit,
  detailsTask,
  setDetailsTask,
  completionNoteInput,
  setCompletionNoteInput,
  onAddCompletionNote,
}: WorkspaceTaskModalsProps) {
  return (
    <>
      <Modal
        isOpen={addTaskModalOpen}
        onClose={() => setAddTaskModalOpen(false)}
        title="Add New Project Task"
        description="Assign a clear milestone task to an approved professional."
        maxWidth="md"
      >
        <form onSubmit={onCreateTaskSubmit} className="space-y-4 text-left -mt-2 text-xs">
          <div>
            <label className="font-semibold text-[#14334A] block mb-1">
              Task Title <span className="text-[#A57E59]">*</span>
            </label>
            <input
              type="text"
              required
              placeholder="e.g., Build the offline-first authentication & login flow"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              className="w-full bg-[#FAF9F6] text-xs sm:text-sm text-[#183047] p-2.5 rounded-xl border border-[#E5E7EB] focus:border-[#70A1A8] outline-none"
            />
          </div>

          <div>
            <label className="font-semibold text-[#14334A] block mb-1">
              Task Description & Acceptance Criteria
            </label>
            <textarea
              rows={3}
              placeholder="Clarify what deliverables and testing outputs are expected..."
              value={newDescription}
              onChange={(e) => setNewDescription(e.target.value)}
              className="w-full bg-[#FAF9F6] text-xs sm:text-sm text-[#183047] p-2.5 rounded-xl border border-[#E5E7EB] focus:border-[#70A1A8] outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="font-semibold text-[#14334A] block mb-1">
                Assign To Team Member
              </label>
              <select
                value={newAssigneeId}
                onChange={(e) => setNewAssigneeId(e.target.value)}
                className="w-full bg-[#FAF9F6] text-xs text-[#183047] p-2.5 rounded-xl border border-[#E5E7EB] focus:border-[#70A1A8] outline-none cursor-pointer"
              >
                {teamMembers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.role})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="font-semibold text-[#14334A] block mb-1">
                Target Deadline
              </label>
              <input
                type="date"
                value={newDeadline}
                onChange={(e) => setNewDeadline(e.target.value)}
                className="w-full bg-[#FAF9F6] text-xs text-[#183047] p-2.5 rounded-xl border border-[#E5E7EB] focus:border-[#70A1A8] outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-semibold text-[#14334A] block mb-1">
                Initial Status
              </label>
              <select
                value={newStatus}
                onChange={(e) => setNewStatus(e.target.value as TaskStatus)}
                className="w-full bg-[#FAF9F6] text-xs text-[#183047] p-2.5 rounded-xl border border-[#E5E7EB] focus:border-[#70A1A8] outline-none"
              >
                <option value="todo">To Do</option>
                <option value="in-progress">In Progress</option>
                <option value="completed">Completed</option>
                <option value="blocked">Blocked</option>
              </select>
            </div>

            <div>
              <label className="font-semibold text-[#14334A] block mb-1">
                Priority
              </label>
              <select
                value={newPriority}
                onChange={(e) => setNewPriority(e.target.value as 'high' | 'medium' | 'low')}
                className="w-full bg-[#FAF9F6] text-xs text-[#183047] p-2.5 rounded-xl border border-[#E5E7EB] focus:border-[#70A1A8] outline-none"
              >
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>
          </div>

          <div className="pt-3 border-t border-[#E5E7EB] flex justify-end gap-2">
            <Button variant="outline-subtle" size="sm" type="button" onClick={() => setAddTaskModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" size="sm" type="submit">
              Create Task
            </Button>
          </div>
        </form>
      </Modal>

      {editingTask && (
        <Modal
          isOpen={true}
          onClose={() => setEditingTask(null)}
          title="Edit Project Task"
          description="Update task details, deadline, and assignment."
          maxWidth="md"
        >
          <form onSubmit={onEditTaskSubmit} className="space-y-4 text-left -mt-2 text-xs">
            <div>
              <label className="font-semibold text-[#14334A] block mb-1">
                Task Title
              </label>
              <input
                type="text"
                required
                value={editingTask.title}
                onChange={(e) => setEditingTask({ ...editingTask, title: e.target.value })}
                className="w-full bg-[#FAF9F6] text-xs sm:text-sm text-[#183047] p-2.5 rounded-xl border border-[#E5E7EB] focus:border-[#70A1A8] outline-none"
              />
            </div>

            <div>
              <label className="font-semibold text-[#14334A] block mb-1">
                Description
              </label>
              <textarea
                rows={3}
                value={editingTask.description}
                onChange={(e) => setEditingTask({ ...editingTask, description: e.target.value })}
                className="w-full bg-[#FAF9F6] text-xs sm:text-sm text-[#183047] p-2.5 rounded-xl border border-[#E5E7EB] focus:border-[#70A1A8] outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-semibold text-[#14334A] block mb-1">
                  Status
                </label>
                <select
                  value={editingTask.status}
                  onChange={(e) => setEditingTask({ ...editingTask, status: e.target.value as TaskStatus })}
                  className="w-full bg-[#FAF9F6] text-xs text-[#183047] p-2.5 rounded-xl border border-[#E5E7EB] focus:border-[#70A1A8] outline-none"
                >
                  <option value="todo">To Do</option>
                  <option value="in-progress">In Progress</option>
                  <option value="completed">Completed</option>
                  <option value="blocked">Blocked</option>
                </select>
              </div>

              <div>
                <label className="font-semibold text-[#14334A] block mb-1">
                  Deadline
                </label>
                <input
                  type="date"
                  value={editingTask.deadline}
                  onChange={(e) => setEditingTask({ ...editingTask, deadline: e.target.value })}
                  className="w-full bg-[#FAF9F6] text-xs text-[#183047] p-2.5 rounded-xl border border-[#E5E7EB] focus:border-[#70A1A8] outline-none"
                />
              </div>
            </div>

            <div>
              <label className="font-semibold text-[#14334A] block mb-1">
                Assigned Team Member
              </label>
              <select
                value={editingTask.assignedTo.id}
                onChange={(e) => {
                  const member = teamMembers.find((m) => m.id === e.target.value);
                  if (member) {
                    setEditingTask({
                      ...editingTask,
                      assignedTo: {
                        id: member.id,
                        name: member.name,
                        avatar: member.avatar,
                        role: member.role,
                      },
                    });
                  }
                }}
                className="w-full bg-[#FAF9F6] text-xs text-[#183047] p-2.5 rounded-xl border border-[#E5E7EB] focus:border-[#70A1A8] outline-none cursor-pointer"
              >
                {teamMembers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.role})
                  </option>
                ))}
              </select>
            </div>

            <div className="pt-3 border-t border-[#E5E7EB] flex justify-end gap-2">
              <Button variant="outline-subtle" size="sm" type="button" onClick={() => setEditingTask(null)}>
                Cancel
              </Button>
              <Button variant="primary" size="sm" type="submit">
                Save Changes
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {detailsTask && (
        <Modal
          isOpen={true}
          onClose={() => setDetailsTask(null)}
          title={detailsTask.title}
          description={`Assigned to ${detailsTask.assignedTo.name} (${detailsTask.assignedTo.role})`}
          maxWidth="md"
        >
          <div className="text-left -mt-2 space-y-4 text-xs">
            <div className="p-3.5 bg-[#FAF9F6] border border-[#E5E7EB] rounded-2xl flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">Status:</span>
                {statusBadge(detailsTask.status)}
              </div>

              <div className="flex items-center gap-1.5 text-xs text-[#14334A] font-semibold">
                <Calendar size={13} className="text-[#70A1A8]" />
                <span>Deadline: {detailsTask.deadline}</span>
              </div>
            </div>

            <div>
              <h5 className="font-bold uppercase tracking-wider text-[#14334A] text-[10px] mb-1">
                Description & Deliverable Context
              </h5>
              <p className="text-sm text-[#183047] leading-relaxed bg-white border border-[#E5E7EB] p-3.5 rounded-2xl">
                {detailsTask.description}
              </p>
            </div>

            <div>
              <h5 className="font-bold uppercase tracking-wider text-[#14334A] text-[10px] mb-1.5">
                Volunteer Progress & Completion Notes
              </h5>

              {detailsTask.completionNotes ? (
                <div className="p-3 rounded-2xl bg-[#F0FDF4] border border-[#BBF7D0] text-xs text-[#166534] space-y-1 mb-2">
                  <div className="flex items-center gap-1 font-bold">
                    <CheckCircle2 size={13} />
                    <span>Latest Update:</span>
                  </div>
                  <p>{detailsTask.completionNotes}</p>
                </div>
              ) : (
                <p className="text-[11px] text-[#94A3B8] italic mb-2">No completion notes logged yet.</p>
              )}

              <div className="space-y-2 pt-1">
                <textarea
                  rows={2}
                  placeholder="Add a progress update, test finding, or completion confirmation..."
                  value={completionNoteInput}
                  onChange={(e) => setCompletionNoteInput(e.target.value)}
                  className="w-full bg-[#FAF9F6] text-xs text-[#183047] placeholder-[#94A3B8] p-2.5 rounded-xl border border-[#E5E7EB] focus:border-[#70A1A8] outline-none"
                />
                <div className="flex justify-end">
                  <Button
                    variant="outline-subtle"
                    size="sm"
                    disabled={!completionNoteInput.trim()}
                    onClick={onAddCompletionNote}
                    className="text-xs"
                  >
                    Post Progress Note
                  </Button>
                </div>
              </div>
            </div>

            {!isStudent && (
              <div className="pt-3 border-t border-[#E5E7EB] flex items-center justify-end">
                <Button
                  variant="outline-subtle"
                  size="sm"
                  onClick={() => {
                    const t = detailsTask;
                    setDetailsTask(null);
                    setEditingTask(t);
                  }}
                  leftIcon={<Edit size={13} />}
                  className="text-xs"
                >
                  Edit Task
                </Button>
              </div>
            )}
          </div>
        </Modal>
      )}
    </>
  );
}
