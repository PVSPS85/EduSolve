import React from 'react';
import { WorkspaceUpdate, WorkspaceTask, WorkspaceTeamMember } from '../../types';
import {
  Clock,
  FileText,
} from "../ui/icons";

export interface WorkspaceUpdatesTabProps {
  updates: WorkspaceUpdate[];
  tasks: WorkspaceTask[];
  teamMembers: WorkspaceTeamMember[];
  userRole: 'student' | 'ngo';
  onPostUpdate?: (input: { summary: string; relatedTaskId?: string | null }) => Promise<void>;
}

export default function WorkspaceUpdatesTab({
  updates,
}: WorkspaceUpdatesTabProps) {
  return (
    <div className="space-y-6 text-left py-6">
      
      {/* 1. Top Info Bar */}
      <div className="bg-white rounded-3xl border border-[#E5E7EB] p-4 sm:p-5 shadow-xs flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Clock size={16} className="text-[#70A1A8]" />
            <h3 className="font-bold text-sm text-[#14334A] uppercase tracking-wider">
              Workspace Activity & Audit History ({updates.length})
            </h3>
          </div>
          <span className="text-xs text-[#64748B] mt-0.5 block">
            System-generated audit trail of tasks, team invitations, file uploads, and submitted progress check-ins.
          </span>
        </div>
      </div>

      {/* 2. Timeline Feed */}
      <div className="bg-white rounded-3xl border border-[#E5E7EB] p-6 sm:p-8 shadow-[0_4px_24px_rgba(20,51,74,0.04)] space-y-8">
        {updates.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#64748B]">
            No workspace activity events recorded yet.
          </div>
        ) : (
        <div className="relative border-l-2 border-[#E5E7EB] ml-3 sm:ml-4 space-y-8">
          {updates.map((update, idx) => (
            <div key={update.id} className="relative pl-6 sm:pl-8 group">
              {/* Timeline Node Dot */}
              <div className="absolute -left-[9px] top-1.5 w-4 h-4 rounded-full bg-white border-3 border-[#70A1A8] group-hover:border-[#14334A] transition-colors shadow-2xs" />

              <div className="bg-[#FAF9F6] border border-[#E5E7EB] rounded-2xl p-4 sm:p-5 space-y-2.5 shadow-2xs">
                {/* Author & Timestamp */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#F1F5F9] pb-2 text-xs">
                  <div className="flex items-center gap-2.5">
                    <img
                      src={update.author.avatar}
                      alt={update.author.name}
                      className="w-7 h-7 rounded-full object-cover border border-[#E5E7EB]"
                    />
                    <div>
                      <strong className="text-[#14334A] block leading-tight">
                        {update.author.name}
                      </strong>
                      <span className="text-[10px] text-[#64748B] block">
                        {update.author.role}
                      </span>
                    </div>
                  </div>

                  <span className="text-[11px] text-[#94A3B8] font-medium">
                    {update.timestamp}
                  </span>
                </div>

                {/* Related Task Tag */}
                {update.relatedTask && (
                  <div className="inline-flex items-center gap-1.5 text-[10px] font-bold text-[#836527] bg-[#FAF3E5] px-2.5 py-0.5 rounded-full border border-[#EDD7AE]">
                    <span>Milestone:</span>
                    <span className="text-[#14334A] truncate max-w-xs">{update.relatedTask}</span>
                  </div>
                )}

                {/* Content */}
                <p className="text-xs sm:text-sm text-[#183047] leading-relaxed">
                  {update.content}
                </p>

                {/* Attachment Badge */}
                {update.attachment && (
                  <div className="inline-flex items-center gap-2 p-2 px-3 rounded-xl bg-white border border-[#E5E7EB] text-xs text-[#14334A] font-semibold mt-1">
                    <FileText size={15} className="text-[#70A1A8]" />
                    <span>{update.attachment.name}</span>
                    <span className="text-[10px] text-[#94A3B8]">({update.attachment.size})</span>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
        )}
      </div>

    </div>
  );
}
