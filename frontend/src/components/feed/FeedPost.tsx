import React from 'react';
import { Project } from '../../types';
import { ArrowRight, Building2 } from "../ui/icons";
import Button from '../ui/Button';

export interface FeedPostProps {
  project: Project;
  userRole: 'student' | 'ngo';
  onSelectProject: (project: Project) => void;
  onSelectNgoProfile?: (orgName: string) => void;
}

export default function FeedPost({
  project,
  userRole,
  onSelectProject,
  onSelectNgoProfile,
}: FeedPostProps) {
  const isStudent = userRole === 'student';

  return (
    <article className="bg-white rounded-2xl border border-[#E5E7EB] p-5 sm:p-6 shadow-2xs hover:border-[#C8B294] transition-colors text-left space-y-3">
      {/* 1. Organization Name */}
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => onSelectNgoProfile?.(project.organization)}
          className="inline-flex items-center gap-2 text-xs font-bold text-[#64748B] hover:text-[#14334A] transition-colors cursor-pointer text-left focus:outline-none min-w-0"
          title={`View ${project.organization} profile`}
        >
          <Building2 size={14} className="text-[#836527] shrink-0" />
          <span className="truncate">{project.organization}</span>
        </button>

        {project.isOwnListing && !isStudent && (
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#1E4663] bg-[#EBF4F5] px-2.5 py-0.5 rounded-full border border-[#70A1A8]/40 shrink-0">
            Your Organization
          </span>
        )}
      </div>

      {/* 2. Problem Statement */}
      <div className="space-y-1.5">
        <h3 className="text-base sm:text-lg font-extrabold text-[#14334A] leading-snug">
          {project.title}
        </h3>
        <p className="text-xs sm:text-sm text-[#475569] leading-relaxed line-clamp-3">
          {project.description}
        </p>
      </div>

      {/* 3. Single Primary Action */}
      <div className="pt-1 flex justify-end">
        <Button
          type="button"
          variant="primary"
          size="sm"
          onClick={() => onSelectProject(project)}
          rightIcon={<ArrowRight size={14} />}
        >
          View Details
        </Button>
      </div>
    </article>
  );
}
