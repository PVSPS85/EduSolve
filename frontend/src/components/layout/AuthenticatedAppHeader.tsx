import React, { useState } from 'react';
import Button from '../ui/Button';
import NotificationBell from '../ui/NotificationBell';
import {
  Briefcase,
  Building2,
  Compass,
  FileText,
  Folder,
  Menu,
  MessageSquare,
  Plus,
  User,
  X,
} from "../ui/icons";

export type AuthenticatedNavSection =
  | 'dashboard'
  | 'explore'
  | 'my-projects'
  | 'applications'
  | 'workspaces'
  | 'messages'
  | 'profile'
  | 'post-problem';

export interface AuthenticatedAppHeaderProps {
  userRole: 'student' | 'ngo';
  activeSection: AuthenticatedNavSection;
  subtitle?: string;
  canPostProblems?: boolean;
  onNavigateDashboard: () => void;
  onNavigateExplore: () => void;
  onNavigateMyProjects?: () => void;
  onNavigateApplications?: () => void;
  onNavigateWorkspaces: () => void;
  onNavigateMessages: () => void;
  onNavigateProfile: () => void;
  onNavigatePostProblem?: () => void;
  onNavigatePath?: (path: string) => void;
  onSignOut?: () => void;
}

export default function AuthenticatedAppHeader({
  userRole,
  activeSection,
  subtitle,
  canPostProblems = true,
  onNavigateDashboard,
  onNavigateExplore,
  onNavigateMyProjects,
  onNavigateApplications,
  onNavigateWorkspaces,
  onNavigateMessages,
  onNavigateProfile,
  onNavigatePostProblem,
  onNavigatePath,
  onSignOut,
}: AuthenticatedAppHeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const isStudent = userRole === 'student';

  const navItems: {
    id: AuthenticatedNavSection;
    label: string;
    icon: React.ComponentType<{ size?: number; className?: string }>;
    onClick: () => void;
  }[] = [
    {
      id: 'explore',
      label: 'Explore',
      icon: Compass,
      onClick: onNavigateExplore,
    },
    ...(isStudent
      ? [
          {
            id: 'applications' as const,
            label: 'My Applications',
            icon: FileText,
            onClick: onNavigateApplications ?? onNavigateDashboard,
          },
        ]
      : [
          {
            id: 'my-projects' as const,
            label: 'My Projects',
            icon: Briefcase,
            onClick: onNavigateMyProjects ?? onNavigateExplore,
          },
        ]),
    {
      id: 'workspaces',
      label: 'Workspaces',
      icon: Folder,
      onClick: onNavigateWorkspaces,
    },
    {
      id: 'messages',
      label: 'Messages',
      icon: MessageSquare,
      onClick: onNavigateMessages,
    },
    {
      id: 'profile',
      label: 'Profile',
      icon: isStudent ? User : Building2,
      onClick: onNavigateProfile,
    },
  ];

  const handleMobileNav = (fn: () => void) => {
    setMobileMenuOpen(false);
    fn();
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-[#E5E7EB] shadow-2xs">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          <div className="flex items-center gap-3 sm:gap-5">
            <button
              type="button"
              onClick={onNavigateDashboard}
              className="flex items-center gap-2.5 text-left group cursor-pointer focus:outline-none"
              aria-label="EduSolve Dashboard"
            >
              <div className="w-9 h-9 rounded-xl bg-[#14334A] flex items-center justify-center shadow-xs group-hover:bg-[#1E4663] transition-colors">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                  <circle cx="7" cy="8" r="3.5" fill="#EDD7AE" />
                  <circle cx="17" cy="16" r="3.5" fill="#70A1A8" />
                  <path d="M9.5 9.5L14.5 14.5" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
                  <circle cx="12" cy="12" r="1.5" fill="#FFFFFF" />
                </svg>
              </div>
              <div className="flex flex-col">
                <span className="font-extrabold text-base sm:text-lg tracking-tight text-[#14334A] leading-tight">
                  EduSolve
                </span>
                <span className="text-[10px] font-semibold text-[#64748B] tracking-wider uppercase -mt-0.5">
                  {subtitle || (isStudent ? 'Professional Portal' : 'Organization Portal')}
                </span>
              </div>
            </button>

            <nav
              className="hidden lg:flex items-center gap-1 pl-4 border-l border-[#E5E7EB]"
              aria-label="Primary application navigation"
            >
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={item.onClick}
                    aria-current={isActive ? 'page' : undefined}
                    className={`px-3 py-1.5 rounded-lg text-xs transition-colors cursor-pointer flex items-center gap-1.5 ${
                      isActive
                        ? 'font-bold bg-[#EBF4F5] text-[#14334A]'
                        : 'font-semibold text-[#64748B] hover:text-[#14334A] hover:bg-[#FAF9F6]'
                    }`}
                  >
                    <Icon size={14} className={isActive ? 'text-[#70A1A8]' : ''} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5">
            {!isStudent && canPostProblems && onNavigatePostProblem && (
              <Button
                variant="primary"
                size="sm"
                onClick={onNavigatePostProblem}
                leftIcon={<Plus size={14} />}
                className="hidden sm:inline-flex bg-[#14334A] shadow-xs text-xs"
              >
                Post a Problem
              </Button>
            )}

            <NotificationBell onNavigatePath={onNavigatePath} />

            {onSignOut && (
              <button
                type="button"
                onClick={onSignOut}
                className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-[#E5E7EB] hover:border-[#70A1A8] bg-[#FAF9F6] text-xs font-semibold text-[#14334A] hover:bg-[#EBF4F5] transition-colors cursor-pointer"
                aria-label="Sign Out"
              >
                <span>Sign Out</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="lg:hidden p-2 rounded-xl text-[#14334A] hover:bg-[#FAF9F6] border border-[#E5E7EB] cursor-pointer"
              aria-label="Toggle navigation"
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
          </div>
        </div>
      </div>

      {mobileMenuOpen && (
        <div className="lg:hidden bg-white border-t border-[#E5E7EB] px-4 py-3 space-y-1.5 shadow-lg">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleMobileNav(item.onClick)}
                className={`w-full text-left px-3 py-2 rounded-xl text-xs flex items-center gap-2 cursor-pointer ${
                  isActive
                    ? 'font-bold bg-[#EBF4F5] text-[#14334A]'
                    : 'font-semibold text-[#64748B] hover:bg-[#FAF9F6] hover:text-[#14334A]'
                }`}
              >
                <Icon size={15} className={isActive ? 'text-[#70A1A8]' : ''} />
                <span>{item.label}</span>
              </button>
            );
          })}
          {!isStudent && canPostProblems && onNavigatePostProblem && (
            <button
              type="button"
              onClick={() => handleMobileNav(onNavigatePostProblem)}
              className="w-full text-left px-3 py-2 rounded-xl text-xs font-bold bg-[#14334A] text-white flex items-center gap-2 cursor-pointer"
            >
              <Plus size={15} />
              <span>Post a Problem</span>
            </button>
          )}
          {onSignOut && (
            <button
              type="button"
              onClick={() => handleMobileNav(onSignOut)}
              className="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold text-[#991B1B] hover:bg-[#FEF2F2] flex items-center gap-2 cursor-pointer"
            >
              <span>Sign Out</span>
            </button>
          )}
        </div>
      )}
    </header>
  );
}
