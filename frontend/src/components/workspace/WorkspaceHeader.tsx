import React from 'react';
import { WorkspaceProject } from '../../types';
import {
  ArrowLeft,
  ShieldCheck,
  CheckCircle2,
  Clock,
  Calendar,
  Users,
  Building2,
  User,
  Sparkles,
} from "../ui/icons";
import Badge from '../ui/Badge';

export interface WorkspaceHeaderProps {
  project: WorkspaceProject;
  userRole: 'student' | 'ngo';
  onToggleRole: () => void;
  onBackToFeed: () => void;
  onOpenMessages: () => void;
  onStartCall: () => void;
  onSubmitDailyProgress: () => void;
}

export default function WorkspaceHeader({
  project,
  userRole,
  onToggleRole,
  onBackToFeed,
  onOpenMessages,
  onStartCall,
  onSubmitDailyProgress,
}: WorkspaceHeaderProps) {
  const isStudent = userRole === 'student';

  return (
    <div className="bg-white border-b border-[#E5E7EB] shadow-2xs text-left">
      {/* 1. Top Bar: Return Link & Role Switcher */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex items-center justify-between border-b border-[#F1F5F9] text-xs">
        <button
          onClick={onBackToFeed}
          className="inline-flex items-center gap-1.5 font-semibold text-[#14334A] hover:text-[#70A1A8] py-1 px-2.5 rounded-lg hover:bg-[#FAF9F6] transition-colors cursor-pointer"
        >
          <ArrowLeft size={14} />
          <span>Back to My Projects & Feed</span>
        </button>

        {/* Workspace Security Indicator */}
        <div className="flex items-center gap-3">
          <div className="hidden sm:flex items-center gap-1.5 text-[#16A34A] bg-[#F0FDF4] px-2.5 py-0.5 rounded-full border border-[#BBF7D0] text-[11px] font-bold">
            <span className="w-1.5 h-1.5 rounded-full bg-[#16A34A] animate-pulse" />
            <span>Private Team Workspace</span>
          </div>
        </div>
      </div>

      {/* 2. Main Project Identity Banner */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6">
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-5">
          
          {/* Left: Titles, Status, & Dates */}
          <div className="flex items-start min-w-0">
            <div className="min-w-0">
              {/* Category, Status & NGO Organization */}
              <div className="flex flex-wrap items-center gap-2 mb-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#70A1A8] bg-[#EBF4F5] px-2.5 py-0.5 rounded-full border border-[#70A1A8]/40">
                  {project.category}
                </span>

                <span className="text-[10px] font-bold text-[#836527] bg-[#FAF3E5] px-2.5 py-0.5 rounded-full border border-[#EDD7AE] flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#836527]" />
                  <span>{project.status}</span>
                </span>

                <span className="text-xs text-[#64748B] font-medium hidden sm:inline">
                  Lead Organization:{' '}
                  <strong className="text-[#14334A]">{project.organization}</strong>
                </span>
              </div>

              {/* Title */}
              <h1 className="text-xl sm:text-2xl font-extrabold text-[#14334A] tracking-tight leading-tight">
                {project.title}
              </h1>

              {/* Timeline Dates & Meta */}
              <div className="flex flex-wrap items-center gap-3 text-xs text-[#64748B] mt-2">
                <span className="flex items-center gap-1">
                  <Calendar size={13} className="text-[#70A1A8]" />
                  <span>Started: {project.startDate}</span>
                </span>
                <span>•</span>
                <span className="flex items-center gap-1">
                  <Clock size={13} className="text-[#70A1A8]" />
                  <span>Target Completion: <strong>{project.targetCompletionDate}</strong></span>
                </span>
                <span className="hidden sm:inline">•</span>
                <span className="hidden sm:flex items-center gap-1">
                  <Users size={13} className="text-[#70A1A8]" />
                  <span>{project.team.length} Approved Members</span>
                </span>
              </div>
            </div>
          </div>

        </div>
      </div>
    </div>
  );
}
