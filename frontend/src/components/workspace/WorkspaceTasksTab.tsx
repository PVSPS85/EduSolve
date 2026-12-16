import React, { useState } from 'react';
import { WorkspaceTask, TaskStatus, WorkspaceTeamMember } from '../../types';
import { useAuth } from '../../contexts/AuthContext';
import Button from '../ui/Button';
import Badge from '../ui/Badge';
import WorkspaceTaskModals from './WorkspaceTaskModals';
import {
  CheckSquare,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Plus,
  Search,
  Filter,
  Calendar,
  User,
  Edit,
  Trash2,
  Check,
  X,
  FileText,
  AlertCircle,
  Building2,
} from "../ui/icons";

export interface WorkspaceTasksTabProps {
  tasks: WorkspaceTask[];
  teamMembers: WorkspaceTeamMember[];
  userRole: 'student' | 'ngo';
  onAddTask: (task: Omit<WorkspaceTask, 'id'>) => void;
  onUpdateTask: (task: WorkspaceTask) => void;
  onDeleteTask: (taskId: string) => void;
}

export default function WorkspaceTasksTab({
  tasks,
  teamMembers,
  userRole,
  onAddTask,
  onUpdateTask,
  onDeleteTask,
}: WorkspaceTasksTabProps) {
  const { user } = useAuth();
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [assigneeFilter, setAssigneeFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Modals state
  const [addTaskModalOpen, setAddTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<WorkspaceTask | null>(null);
  const [detailsTask, setDetailsTask] = useState<WorkspaceTask | null>(null);

  // New task form state
  const [newTitle, setNewTitle] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newAssigneeId, setNewAssigneeId] = useState(teamMembers[1]?.id || teamMembers[0]?.id || '');
  const [newDeadline, setNewDeadline] = useState('');
  const [newPriority, setNewPriority] = useState<'high' | 'medium' | 'low'>('medium');
  const [newStatus, setNewStatus] = useState<TaskStatus>('todo');

  // Developer completion note state for details modal
  const [completionNoteInput, setCompletionNoteInput] = useState('');

  const isStudent = userRole === 'student';

  // Filter tasks
  const filteredTasks = tasks.filter((t) => {
    if (statusFilter !== 'all' && t.status !== statusFilter) return false;
    if (assigneeFilter !== 'all' && t.assignedTo.id !== assigneeFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchTitle = t.title.toLowerCase().includes(q);
      const matchDesc = t.description.toLowerCase().includes(q);
      const matchAssignee = t.assignedTo.name.toLowerCase().includes(q);
      if (!matchTitle && !matchDesc && !matchAssignee) return false;
    }
    return true;
  });

  const statusBadge = (status: TaskStatus) => {
    switch (status) {
      case 'completed':
        return (
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#166534] bg-[#F0FDF4] px-2.5 py-1 rounded-full border border-[#BBF7D0]">
            <CheckCircle2 size={12} className="text-[#16A34A]" />
            <span>Completed</span>
          </span>
        );
      case 'in-progress':
        return (
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#14334A] bg-[#EBF4F5] px-2.5 py-1 rounded-full border border-[#70A1A8]/40">
            <Clock size={12} className="text-[#70A1A8]" />
            <span>In Progress</span>
          </span>
        );
      case 'todo':
        return (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#64748B] bg-[#FAF9F6] px-2.5 py-1 rounded-full border border-[#E5E7EB]">
            To Do
          </span>
        );
      case 'blocked':
        return (
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#991B1B] bg-[#FEF2F2] px-2.5 py-1 rounded-full border border-[#FCA5A5]">
            <AlertCircle size={12} className="text-[#DC2626]" />
            <span>Blocked</span>
          </span>
        );
    }
  };

  const handleCreateTaskSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;

    const assignedMember = teamMembers.find((m) => m.id === newAssigneeId) || teamMembers[0];

    onAddTask({
      title: newTitle.trim(),
      description: newDescription.trim() || 'No additional description provided.',
      assignedTo: {
        id: assignedMember.id,
        name: assignedMember.name,
        avatar: assignedMember.avatar,
        role: assignedMember.role,
      },
      deadline: newDeadline,
      status: newStatus,
      priority: newPriority,
      updatedAt: 'Just now',
    });

    setNewTitle('');
    setNewDescription('');
    setAddTaskModalOpen(false);
  };

  const handleEditTaskSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTask || !editingTask.title.trim()) return;

    onUpdateTask(editingTask);
    setEditingTask(null);
  };

  const handleQuickStatusChange = (task: WorkspaceTask, nextStatus: TaskStatus) => {
    onUpdateTask({
      ...task,
      status: nextStatus,
      updatedAt: 'Just now',
    });
  };

  const handleAddCompletionNote = () => {
    if (!detailsTask || !completionNoteInput.trim()) return;
    const updated = {
      ...detailsTask,
      completionNotes: completionNoteInput.trim(),
      updatedAt: 'Just now',
    };
    onUpdateTask(updated);
    setDetailsTask(updated);
    setCompletionNoteInput('');
  };

  return (
    <div className="space-y-6 text-left py-6">
      
      {/* 1. Top Controls Bar: Search, Filters, Role Notice & Add Task */}
      <div className="bg-white rounded-3xl border border-[#E5E7EB] p-4 sm:p-5 shadow-xs flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4">
        
        {/* Search & Filters */}
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          {/* Search Input */}
          <div className="relative min-w-[220px] flex-1 sm:flex-none">
            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#94A3B8]">
              <Search size={15} />
            </span>
            <input
              type="text"
              placeholder="Search tasks by name or assignee..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-[#FAF9F6] text-xs sm:text-sm text-[#183047] placeholder-[#94A3B8] rounded-xl pl-9 pr-3 py-2 border border-[#E5E7EB] focus:border-[#70A1A8] outline-none"
            />
          </div>

          {/* Status Filter Dropdown */}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="bg-[#FAF9F6] text-xs font-semibold text-[#183047] rounded-xl px-3 py-2 border border-[#E5E7EB] focus:border-[#70A1A8] outline-none cursor-pointer"
          >
            <option value="all">All Statuses</option>
            <option value="todo">To Do</option>
            <option value="in-progress">In Progress</option>
            <option value="completed">Completed</option>
            <option value="blocked">Blocked</option>
          </select>

          {/* Assignee Filter Dropdown */}
          <select
            value={assigneeFilter}
            onChange={(e) => setAssigneeFilter(e.target.value)}
            className="bg-[#FAF9F6] text-xs font-semibold text-[#183047] rounded-xl px-3 py-2 border border-[#E5E7EB] focus:border-[#70A1A8] outline-none cursor-pointer"
          >
            <option value="all">All Assignees</option>
            {teamMembers.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} ({m.isNgoLead ? 'NPO' : 'Professional'})
              </option>
            ))}
          </select>
        </div>

        {/* Right Actions: Add Task Button (Role-Aware) */}
        <div className="flex items-center gap-3">
          <span className="text-xs text-[#64748B] hidden sm:inline">
            Showing <strong>{filteredTasks.length}</strong> of {tasks.length} tasks
          </span>

          {!isStudent ? (
            <Button
              variant="primary"
              size="sm"
              onClick={() => setAddTaskModalOpen(true)}
              leftIcon={<Plus size={15} />}
              className="text-xs shadow-xs"
            >
              Add New Task
            </Button>
          ) : (
            <div className="text-[11px] text-[#64748B] bg-[#FAF9F6] px-3 py-1.5 rounded-xl border border-[#E5E7EB]">
              Professional view: update your assigned tasks
            </div>
          )}
        </div>

      </div>

      {/* 2. Main Desktop Tasks Table / Mobile Tasks Cards (NO KANBAN) */}
      <div className="bg-white rounded-3xl border border-[#E5E7EB] shadow-[0_4px_24px_rgba(20,51,74,0.04)] overflow-hidden">
        
        {/* DESKTOP TABLE VIEW (Visible on sm and up) */}
        <div className="hidden sm:block overflow-x-auto">
          <table className="w-full text-left text-xs divide-y divide-[#E5E7EB]">
            {/* Table Header */}
            <thead className="bg-[#FAF9F6] text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
              <tr>
                <th scope="col" className="py-3.5 pl-6 pr-4 font-bold">
                  Task & Milestone Details
                </th>
                <th scope="col" className="py-3.5 px-4 font-bold">
                  Assigned To
                </th>
                <th scope="col" className="py-3.5 px-4 font-bold">
                  Deadline
                </th>
                <th scope="col" className="py-3.5 px-4 font-bold">
                  Status
                </th>
                <th scope="col" className="py-3.5 px-4 font-bold">
                  Last Updated
                </th>
                <th scope="col" className="py-3.5 pl-4 pr-6 text-right font-bold">
                  Actions
                </th>
              </tr>
            </thead>

            {/* Table Body */}
            <tbody className="divide-y divide-[#F1F5F9] bg-white">
              {filteredTasks.map((task) => {
                const isAssignedToCurrentUser =
                  isStudent && !!user && task.assignedTo.id === user.id;

                return (
                  <tr
                    key={task.id}
                    className="hover:bg-[#FAF9F6]/80 transition-colors group"
                  >
                    {/* Column 1: Task Title & Description */}
                    <td className="py-4 pl-6 pr-4">
                      <div className="space-y-0.5">
                        <button
                          type="button"
                          onClick={() => setDetailsTask(task)}
                          className="font-bold text-sm text-[#14334A] group-hover:text-[#70A1A8] transition-colors text-left cursor-pointer focus:outline-none"
                        >
                          {task.title}
                        </button>
                        <p className="text-[#64748B] line-clamp-1 max-w-md text-xs">
                          {task.description}
                        </p>
                      </div>
                    </td>

                    {/* Column 2: Assigned To */}
                    <td className="py-4 px-4 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <img
                          src={task.assignedTo.avatar}
                          alt={task.assignedTo.name}
                          className="w-7 h-7 rounded-full object-cover border border-[#E5E7EB]"
                        />
                        <div>
                          <strong className="block text-[#14334A] leading-tight text-xs">
                            {task.assignedTo.name}
                          </strong>
                          <span className="text-[10px] text-[#94A3B8] block">
                            {task.assignedTo.role}
                          </span>
                        </div>
                      </div>
                    </td>

                    {/* Column 3: Deadline */}
                    <td className="py-4 px-4 whitespace-nowrap">
                      <div className="flex items-center gap-1.5 text-xs text-[#183047]">
                        <Calendar size={13} className="text-[#70A1A8]" />
                        <span className="font-semibold">{task.deadline}</span>
                      </div>
                    </td>

                    {/* Column 4: Status (Quick change for permitted user) */}
                    <td className="py-4 px-4 whitespace-nowrap">
                      {!isStudent || isAssignedToCurrentUser ? (
                        <select
                          value={task.status}
                          onChange={(e) =>
                            handleQuickStatusChange(task, e.target.value as TaskStatus)
                          }
                          className="text-xs font-semibold bg-[#FAF9F6] border border-[#E5E7EB] rounded-xl px-2.5 py-1 outline-none cursor-pointer hover:border-[#70A1A8]"
                        >
                          <option value="todo">To Do</option>
                          <option value="in-progress">In Progress</option>
                          <option value="completed">Completed</option>
                          <option value="blocked">Blocked</option>
                        </select>
                      ) : (
                        statusBadge(task.status)
                      )}
                    </td>

                    <td className="py-4 px-4 whitespace-nowrap text-[11px] text-[#64748B]">
                      {task.updatedAt || 'Not updated yet'}
                    </td>

                    {/* Column 5: Actions */}
                    <td className="py-4 pl-4 pr-6 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setDetailsTask(task)}
                          className="p-1.5 text-[#64748B] hover:text-[#14334A] hover:bg-[#FAF9F6] rounded-lg transition-colors cursor-pointer text-xs font-semibold"
                          title="View Task Details"
                        >
                          Details
                        </button>

                        {!isStudent && (
                          <>
                            <button
                              type="button"
                              onClick={() => setEditingTask(task)}
                              className="p-1.5 text-[#70A1A8] hover:text-[#14334A] hover:bg-[#EBF4F5] rounded-lg transition-colors cursor-pointer"
                              title="Edit Task"
                            >
                              <Edit size={14} />
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                if (
                                  window.confirm(
                                    `Delete task "${task.title}"? This action cannot be undone.`,
                                  )
                                ) {
                                  onDeleteTask(task.id);
                                }
                              }}
                              className="p-1.5 text-[#94A3B8] hover:text-[#EA4335] hover:bg-[#FEF2F2] rounded-lg transition-colors cursor-pointer"
                              title="Delete Task"
                            >
                              <Trash2 size={14} />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* MOBILE CARDS VIEW (Visible on xs screens) */}
        <div className="sm:hidden divide-y divide-[#F1F5F9] p-2">
          {filteredTasks.map((task) => (
            <div key={task.id} className="p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <h4
                  onClick={() => setDetailsTask(task)}
                  className="font-bold text-sm text-[#14334A] leading-snug cursor-pointer"
                >
                  {task.title}
                </h4>
                {statusBadge(task.status)}
              </div>

              <p className="text-xs text-[#64748B]">{task.description}</p>

              <div className="flex items-center justify-between text-xs pt-1 border-t border-[#F1F5F9]">
                <div className="flex items-center gap-2">
                  <img
                    src={task.assignedTo.avatar}
                    alt={task.assignedTo.name}
                    className="w-5 h-5 rounded-full object-cover"
                  />
                  <span className="font-medium text-[#183047]">{task.assignedTo.name}</span>
                </div>

                <div className="flex items-center gap-1 text-[#836527] font-semibold text-[11px]">
                  <Calendar size={12} />
                  <span>{task.deadline}</span>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <span className="mr-auto text-[10px] text-[#94A3B8] self-center">
                  Updated {task.updatedAt || 'not yet'}
                </span>
                <Button
                  variant="outline-subtle"
                  size="sm"
                  onClick={() => setDetailsTask(task)}
                  className="text-xs py-1"
                >
                  View Details
                </Button>
              </div>
            </div>
          ))}
        </div>

        {/* Empty State */}
        {filteredTasks.length === 0 && (
          <div className="p-12 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-[#FAF9F6] border border-[#E5E7EB] text-[#94A3B8] flex items-center justify-center mx-auto">
              <CheckSquare size={24} />
            </div>
            <h4 className="font-bold text-sm text-[#14334A]">No tasks match your filter</h4>
            <p className="text-xs text-[#64748B] max-w-sm mx-auto">
              Reset status and assignee filters or create a new task to continue milestone planning.
            </p>
          </div>
        )}

      </div>

      <WorkspaceTaskModals
        teamMembers={teamMembers}
        isStudent={isStudent}
        statusBadge={statusBadge}
        addTaskModalOpen={addTaskModalOpen}
        setAddTaskModalOpen={setAddTaskModalOpen}
        newTitle={newTitle}
        setNewTitle={setNewTitle}
        newDescription={newDescription}
        setNewDescription={setNewDescription}
        newAssigneeId={newAssigneeId}
        setNewAssigneeId={setNewAssigneeId}
        newDeadline={newDeadline}
        setNewDeadline={setNewDeadline}
        newStatus={newStatus}
        setNewStatus={setNewStatus}
        newPriority={newPriority}
        setNewPriority={setNewPriority}
        onCreateTaskSubmit={handleCreateTaskSubmit}
        editingTask={editingTask}
        setEditingTask={setEditingTask}
        onEditTaskSubmit={handleEditTaskSubmit}
        detailsTask={detailsTask}
        setDetailsTask={setDetailsTask}
        completionNoteInput={completionNoteInput}
        setCompletionNoteInput={setCompletionNoteInput}
        onAddCompletionNote={handleAddCompletionNote}
      />
    </div>
  );
}
