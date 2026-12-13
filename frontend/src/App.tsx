import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router';
import Navbar from './components/layout/Navbar';
import HeroSection from './components/landing/HeroSection';
import HowItWorksSection from './components/landing/HowItWorksSection';
import BothSidesSection from './components/landing/BothSidesSection';
import Footer from './components/layout/Footer';
import RoleModal from './components/layout/RoleModal';
import PolicyModal from './components/layout/PolicyModal';

// Authentication Screens
import StudentLogin from './components/auth/StudentLogin';
import NgoLogin from './components/auth/NgoLogin';
import StudentRegister from './components/auth/StudentRegister';
import NgoRegister from './components/auth/NgoRegister';
import EmailVerificationScreen from './components/auth/EmailVerificationScreen';
import ProfileCompletionPlaceholder from './components/auth/ProfileCompletionPlaceholder';
import NgoVerificationPending from './components/auth/NgoVerificationPending';
import ForgotPasswordScreen from './components/auth/ForgotPasswordScreen';
import PasswordResetSentScreen from './components/auth/PasswordResetSentScreen';
import DashboardPreviewPlaceholder from './components/auth/DashboardPreviewPlaceholder';

// Feed & Details Components
import SharedProjectFeed from './components/feed/SharedProjectFeed';
import ProjectDetailsView from './components/feed/ProjectDetailsView';
import QuickApplyModal from './components/feed/QuickApplyModal';

// Dedicated Experiences
import PostProblemPage from './components/ngo/PostProblemPage';
import StudentProfilePage from './components/profile/StudentProfilePage';
import NgoProfilePage from './components/profile/NgoProfilePage';
import MessagesPage from './components/chat/MessagesPage';
import ProjectWorkspacePage from './components/workspace/ProjectWorkspacePage';
import MyWorkspacesPage from './components/workspace/MyWorkspacesPage';

import {
  Project,
  AppScreen,
  StudentRegistrationData,
  NgoRegistrationData,
  ApplicationSubmission,
  ProjectAssignment,
  WorkspaceProject,
} from './types';
import { SAMPLE_PROJECTS } from './data/projects';
import { SAMPLE_STUDENT_PROFILE, SAMPLE_NGO_PROFILE } from './data/profiles';
import { SAMPLE_WORKSPACE_PROJECT } from './data/workspaceData';
import { useAuth } from './contexts/AuthContext';
import { projectService } from './services/projectService';
import { applicationService } from './services/applicationService';
import { workspaceService } from './services/workspaceService';

export default function App() {
  const location = useLocation();
  const navigate = useNavigate();
  const activeSection = location.pathname;
  const {
    user: authUser,
    session,
    role: authRole,
    displayName: authDisplayName,
    organization: authOrganization,
    profileCompleted,
    isLoading: authLoading,
    logout: authLogout,
  } = useAuth();

  const PATH_FOR_SCREEN: Record<AppScreen, string> = {
    home: '/',
    'how-it-works': '/how-it-works',
    about: '/about',
    feed: '/explore',
    'project-details': '/projects/detail',
    'my-workspaces': '/workspaces',
    workspace: '/workspace',
    messages: '/messages',
    'post-problem': '/post-problem',
    'student-profile': '/profile/student',
    'ngo-profile': '/profile/ngo',
    'student-login': '/login/student',
    'ngo-login': '/login/ngo',
    'student-register': '/register/student',
    'ngo-register': '/register/ngo',
    'student-email-verification': '/verify-email/student',
    'ngo-email-verification': '/verify-email/ngo',
    'student-profile-completion-placeholder': '/onboarding/student',
    'ngo-verification-pending': '/onboarding/ngo',
    'forgot-password': '/forgot-password',
    'password-reset-sent': '/password-reset-sent',
    'student-dashboard-preview': '/student/dashboard',
    'ngo-dashboard-preview': '/ngo/dashboard',
  };

  const screenForPath = (pathname: string): AppScreen => {
    if (pathname.startsWith('/projects/')) return 'project-details';
    switch (pathname) {
      case '/explore':
        return 'feed';
      case '/workspaces':
        return 'my-workspaces';
      case '/workspace':
        return 'workspace';
      case '/messages':
        return 'messages';
      case '/post-problem':
        return 'post-problem';
      case '/profile/student':
        return 'student-profile';
      case '/profile/ngo':
        return 'ngo-profile';
      case '/login/student':
        return 'student-login';
      case '/login/ngo':
        return 'ngo-login';
      case '/register/student':
        return 'student-register';
      case '/register/ngo':
        return 'ngo-register';
      case '/verify-email/student':
        return 'student-email-verification';
      case '/verify-email/ngo':
        return 'ngo-email-verification';
      case '/onboarding/student':
        return 'student-profile-completion-placeholder';
      case '/onboarding/ngo':
        return 'ngo-verification-pending';
      case '/forgot-password':
        return 'forgot-password';
      case '/password-reset-sent':
        return 'password-reset-sent';
      case '/student/dashboard':
        return 'student-dashboard-preview';
      case '/ngo/dashboard':
        return 'ngo-dashboard-preview';
      case '/how-it-works':
        return 'how-it-works';
      case '/about':
        return 'about';
      default:
        return 'home';
    }
  };

  // URL pathname is the single source of truth for screen & browser history
  const currentScreen: AppScreen = screenForPath(location.pathname);
  const [previousScreen, setPreviousScreen] = useState<AppScreen>('feed');

  const setCurrentScreen = (target: AppScreen, options?: { replace?: boolean }) => {
    const nextPath =
      target === 'project-details' && selectedProject?.id
        ? `/projects/${selectedProject.id}`
        : PATH_FOR_SCREEN[target] || '/';
    if (location.pathname !== nextPath) {
      navigate(nextPath, options);
    }
  };

  // Shared active role across workspace, feed and chat ('student' or 'ngo')
  const [feedRole, setFeedRole] = useState<'student' | 'ngo'>('student');

  // Dynamic projects list loaded from Supabase
  const [projectsList, setProjectsList] = useState<Project[]>([]);
  const [projectsLoading, setProjectsLoading] = useState<boolean>(true);
  const [projectsError, setProjectsError] = useState<string | null>(null);
  const [projectsPage, setProjectsPage] = useState<number>(0);
  const [hasMoreProjects, setHasMoreProjects] = useState<boolean>(false);
  const [loadingMoreProjects, setLoadingMoreProjects] = useState<boolean>(false);
  const [selectedNgoOrgId, setSelectedNgoOrgId] = useState<string | undefined>(undefined);

  // Persistent bookmarks & dismissals state across feed & details
  const [savedProjectIds, setSavedProjectIds] = useState<string[]>([]);
  const [dismissedProjectIds, setDismissedProjectIds] = useState<string[]>([]);

  // Persistent submitted applications list loaded from Supabase
  const [applications, setApplications] = useState<ApplicationSubmission[]>([]);
  const [applicationsLoading, setApplicationsLoading] = useState<boolean>(false);
  const [applicationsError, setApplicationsError] = useState<string | null>(null);

  // Selected project for details view
  const [selectedProject, setSelectedProject] = useState<Project>(SAMPLE_PROJECTS[0]);

  // Details page quick apply modal state
  const [detailsApplyModalOpen, setDetailsApplyModalOpen] = useState(false);

  // Modal states for Homepage
  const [roleModalOpen, setRoleModalOpen] = useState(false);
  const [roleModalInitialRole, setRoleModalInitialRole] = useState<'student' | 'ngo' | 'sign-in' | null>(null);

  const [policyModalOpen, setPolicyModalOpen] = useState(false);
  const [selectedPolicy, setSelectedPolicy] = useState<string>('Privacy Policy');

  // Session / flow data passed between auth screens
  const [registeredStudent, setRegisteredStudent] = useState<StudentRegistrationData | null>(null);
  const [registeredNgo, setRegisteredNgo] = useState<NgoRegistrationData | null>(null);
  const [recoveryEmail, setRecoveryEmail] = useState<string>('');
  const [recoveryRole, setRecoveryRole] = useState<'student' | 'ngo'>('student');
  const resolvedAuthRole: 'student' | 'ngo' | null =
    authRole === 'student' || authRole === 'ngo' ? authRole : null;
  const authenticatedUser =
    session && resolvedAuthRole
      ? {
          name:
            authDisplayName ||
            (resolvedAuthRole === 'student' ? 'Student Volunteer' : 'Partner Representative'),
          role: resolvedAuthRole,
        }
      : null;
  const [assignedWorkspaceProject, setAssignedWorkspaceProject] =
    useState<WorkspaceProject | null>(null);
  const [workspacesList, setWorkspacesList] = useState<WorkspaceProject[]>([]);
  const [workspacesLoading, setWorkspacesLoading] = useState<boolean>(false);
  const [workspacesError, setWorkspacesError] = useState<string | null>(null);
  const [startProjectCallOnMessages, setStartProjectCallOnMessages] = useState(false);

  useEffect(() => {
    if (resolvedAuthRole) {
      setFeedRole(resolvedAuthRole);
    }
  }, [resolvedAuthRole]);

  const isProtectedStudentScreen =
    currentScreen === 'student-profile' || currentScreen === 'student-dashboard-preview';
  const isProtectedNgoScreen =
    currentScreen === 'post-problem' || currentScreen === 'ngo-dashboard-preview';
  const isProtectedAuthScreen =
    currentScreen === 'my-workspaces' ||
    currentScreen === 'workspace' ||
    currentScreen === 'messages';
  const isProtectedScreen =
    isProtectedStudentScreen || isProtectedNgoScreen || isProtectedAuthScreen;

  useEffect(() => {
    if (authLoading) return;

    // Never leave an authenticated user stranded on login/public entry pages when clicking Home
    if (
      session &&
      (currentScreen === 'student-login' || currentScreen === 'ngo-login')
    ) {
      const dest =
        authRole === 'ngo' ? '/ngo/dashboard' : '/student/dashboard';
      navigate(dest, { replace: true });
      return;
    }

    if (!isProtectedScreen) return;

    if (!session) {
      navigate(isProtectedNgoScreen ? '/login/ngo' : '/login/student', { replace: true });
      return;
    }

    if (isProtectedStudentScreen && authRole === 'ngo') {
      navigate('/ngo/dashboard', { replace: true });
      return;
    }

    if (isProtectedNgoScreen && authRole === 'student') {
      navigate('/student/dashboard', { replace: true });
      return;
    }

    if (
      currentScreen === 'student-dashboard-preview' &&
      authRole === 'student' &&
      !profileCompleted
    ) {
      navigate('/onboarding/student', { replace: true });
    }
  }, [
    authLoading,
    authRole,
    currentScreen,
    isProtectedNgoScreen,
    isProtectedScreen,
    isProtectedStudentScreen,
    navigate,
    profileCompleted,
    session,
  ]);

  // Keep selectedProject synced when navigating directly/via Back/Forward to /projects/:id
  useEffect(() => {
    if (!location.pathname.startsWith('/projects/')) return;
    const projectId = location.pathname.slice('/projects/'.length);
    if (!projectId) return;
    const match = projectsList.find((p) => p.id === projectId);
    if (match && match.id !== selectedProject?.id) {
      setSelectedProject(match);
    }
  }, [location.pathname, projectsList, selectedProject?.id]);

  // Scroll to top on route change
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [location.pathname]);

  const navigateToPublicPath = (
    path: '/' | '/how-it-works' | '/explore' | '/workspaces' | '/about',
  ) => {
    if (path === '/' && session && resolvedAuthRole) {
      navigate(resolvedAuthRole === 'ngo' ? '/ngo/dashboard' : '/student/dashboard');
      return;
    }
    navigate(path);
  };

  const setScreen = (target: AppScreen) => {
    if (target === 'home') {
      if (session && resolvedAuthRole) {
        navigate(resolvedAuthRole === 'ngo' ? '/ngo/dashboard' : '/student/dashboard');
        return;
      }
      navigate('/');
      return;
    }
    setCurrentScreen(target);
  };

  const loadInitialFeed = async () => {
    setProjectsLoading(true);
    setProjectsError(null);
    try {
      const res = await projectService.fetchPublishedProjects({
        page: 0,
        pageSize: 20,
        currentUserOrgId: authOrganization?.id ?? null,
      });
      setProjectsList(res.projects);
      setHasMoreProjects(res.hasMore);
      setProjectsPage(0);
    } catch (err) {
      setProjectsError(err instanceof Error ? err.message : 'Unable to load published projects.');
    } finally {
      setProjectsLoading(false);
    }
  };

  const handleLoadMoreProjects = async () => {
    if (loadingMoreProjects || !hasMoreProjects) return;
    setLoadingMoreProjects(true);
    try {
      const nextPage = projectsPage + 1;
      const res = await projectService.fetchPublishedProjects({
        page: nextPage,
        pageSize: 20,
        currentUserOrgId: authOrganization?.id ?? null,
      });
      setProjectsList((prev) => [...prev, ...res.projects]);
      setHasMoreProjects(res.hasMore);
      setProjectsPage(nextPage);
    } catch (err) {
      setProjectsError(err instanceof Error ? err.message : 'Unable to load more projects.');
    } finally {
      setLoadingMoreProjects(false);
    }
  };

  useEffect(() => {
    void loadInitialFeed();
  }, [authOrganization?.id]);

  useEffect(() => {
    if (!authUser?.id || authRole !== 'student') {
      setSavedProjectIds([]);
      setDismissedProjectIds([]);
      return;
    }
    void Promise.all([
      projectService.fetchSavedProjectIds(authUser.id),
      projectService.fetchDismissedProjectIds(authUser.id),
    ])
      .then(([saved, dismissed]) => {
        setSavedProjectIds(saved);
        setDismissedProjectIds(dismissed);
      })
      .catch(() => {
        // Non-blocking: feed still renders if user has not created student_profiles row yet
      });
  }, [authUser?.id, authRole]);

  // Toggle bookmark / save (persisted to student_saved_projects for authenticated students)
  const handleToggleSave = (projectId: string) => {
    const currentlySaved = savedProjectIds.includes(projectId);
    setSavedProjectIds((prev) =>
      currentlySaved ? prev.filter((id) => id !== projectId) : [...prev, projectId],
    );
    if (authUser?.id && authRole === 'student') {
      void projectService.toggleSavedProject(authUser.id, projectId, currentlySaved).catch(() => {
        setSavedProjectIds((prev) =>
          currentlySaved ? [...prev, projectId] : prev.filter((id) => id !== projectId),
        );
      });
    }
  };

  const handleDismissProject = (projectId: string) => {
    setDismissedProjectIds((prev) => (prev.includes(projectId) ? prev : [...prev, projectId]));
    if (authUser?.id && authRole === 'student') {
      void projectService.dismissProject(authUser.id, projectId).catch(() => {});
    }
  };

  const handleUndoDismissProject = (projectId: string) => {
    setDismissedProjectIds((prev) => prev.filter((id) => id !== projectId));
    if (authUser?.id && authRole === 'student') {
      void projectService.undismissProject(authUser.id, projectId).catch(() => {});
    }
  };

  const loadApplications = async () => {
    if (!authUser?.id) {
      setApplications([]);
      return;
    }
    setApplicationsLoading(true);
    setApplicationsError(null);
    try {
      if (authRole === 'ngo' && authOrganization?.id) {
        const list = await applicationService.fetchNgoApplications(authOrganization.id);
        setApplications(list);
      } else if (authRole === 'student') {
        const list = await applicationService.fetchStudentApplications(authUser.id);
        setApplications(list);
      } else {
        setApplications([]);
      }
    } catch (err) {
      setApplicationsError(
        err instanceof Error ? err.message : 'Unable to load applications.',
      );
    } finally {
      setApplicationsLoading(false);
    }
  };

  useEffect(() => {
    void loadApplications();
  }, [authUser?.id, authRole, authOrganization?.id]);

  const loadWorkspaces = async () => {
    if (!authUser?.id) {
      setWorkspacesList([]);
      setAssignedWorkspaceProject(null);
      return;
    }
    setWorkspacesLoading(true);
    setWorkspacesError(null);
    try {
      const list = await workspaceService.fetchWorkspaces();
      setWorkspacesList(list);
      setAssignedWorkspaceProject((prev) => {
        if (prev) {
          return list.find((w) => w.id === prev.id) ?? list[0] ?? null;
        }
        return list[0] ?? null;
      });
    } catch (err) {
      setWorkspacesError(err instanceof Error ? err.message : 'Unable to load workspaces.');
    } finally {
      setWorkspacesLoading(false);
    }
  };

  useEffect(() => {
    void loadWorkspaces();
  }, [authUser?.id, authRole]);

  // Add new application submission
  const handleApplicationSubmitted = (submission: ApplicationSubmission) => {
    setApplications((prev) => [submission, ...prev.filter((a) => a.id !== submission.id)]);
    void loadApplications();
  };

  // Handle new problem published by NGO
  const handleProjectPublished = (newProject: Project) => {
    setProjectsList((prev) => [newProject, ...prev.filter((p) => p.id !== newProject.id)]);
    setSelectedProject(newProject);
    void loadInitialFeed();
    setScreen('feed');
  };

  // Navigation helpers that record previous screen
  const navigateWithHistory = (target: AppScreen) => {
    setPreviousScreen(currentScreen);
    setScreen(target);
  };

  // Handlers for modal openings on homepage
  const handleOpenRoleModal = (role?: 'student' | 'ngo' | 'sign-in') => {
    setRoleModalInitialRole(role || null);
    setRoleModalOpen(true);
  };

  const handleOpenPolicy = (policyName: string) => {
    setSelectedPolicy(policyName);
    setPolicyModalOpen(true);
  };

  const roleSelectionModal = (
    <RoleModal
      isOpen={roleModalOpen}
      onClose={() => setRoleModalOpen(false)}
      initialRole={roleModalInitialRole}
      onNavigateScreen={setScreen}
      onExploreProjects={() => setScreen('feed')}
    />
  );

  // Auth Flow Handlers
  const handleStudentRegisterSuccess = (data: StudentRegistrationData) => {
    setRegisteredStudent(data);
    setCurrentScreen('student-email-verification');
  };

  const handleNgoRegisterSuccess = (data: NgoRegistrationData) => {
    setRegisteredNgo(data);
    setCurrentScreen('ngo-email-verification');
  };

  const handleResetRequested = (email: string, role: 'student' | 'ngo') => {
    setRecoveryEmail(email);
    setRecoveryRole(role);
    setCurrentScreen('password-reset-sent');
  };

  const handleLoginSuccess = (_name: string, role: 'student' | 'ngo') => {
    setFeedRole(role);
    navigate(role === 'student' ? '/student/dashboard' : '/ngo/dashboard', { replace: true });
  };

  const handleProjectAssigned = (assignment: ProjectAssignment) => {
    const workspace: WorkspaceProject = {
      ...SAMPLE_WORKSPACE_PROJECT,
      id: `workspace-${assignment.projectId}`,
      title: assignment.projectTitle,
      organization: assignment.organization,
      status: 'Planning',
      category: 'Assigned Community Project',
      startDate: 'Today',
      targetCompletionDate: `${assignment.duration} from kickoff`,
      progressPercent: 0,
      headerImage: assignment.projectImage,
      summary: assignment.summary,
      authorizedRepresentative: assignment.authorizedRepresentative,
      assignedStudent: assignment.student.name,
      expectedCommitment: assignment.commitment,
      expectedDeliverables: assignment.deliverables,
      tasks: [],
      files: [],
      team: [
        {
          id: 'member-ngo-lead',
          name: assignment.authorizedRepresentative,
          role: 'Authorized NGO Representative',
          isNgoLead: true,
          avatar:
            'https://images.unsplash.com/photo-1582213782179-e0d53f98f2ca?crop=entropy&cs=tinysrgb&fit=crop&w=160&h=160',
          affiliation: assignment.organization,
          skills: ['Project Oversight', 'Community Coordination'],
          assignedTasksCount: 0,
          completedTasksCount: 0,
          contributionSummary:
            'Authorized project representative responsible for task review, deliverable approval, and team membership decisions.',
        },
        {
          id: assignment.student.id,
          name: assignment.student.name,
          role: 'Assigned Student Lead',
          isNgoLead: false,
          avatar: assignment.student.avatar,
          affiliation: assignment.student.affiliation,
          skills: ['Project Delivery', 'Student Collaboration'],
          assignedTasksCount: 0,
          completedTasksCount: 0,
          contributionSummary:
            'Primary assigned student responsible for daily progress reporting and coordinating approved collaborators.',
        },
      ],
      updates: [
        {
          id: `activity-assigned-${Date.now()}`,
          author: {
            name: assignment.authorizedRepresentative,
            role: 'Authorized NGO Representative',
            avatar:
              'https://images.unsplash.com/photo-1582213782179-e0d53f98f2ca?crop=entropy&cs=tinysrgb&fit=crop&w=120&h=120',
          },
          timestamp: 'Just now',
          content: `Project assigned to ${assignment.student.name}.`,
        },
        {
          id: `activity-workspace-${Date.now()}`,
          author: {
            name: 'EduSolve Prototype',
            role: 'Illustrative System Event',
            avatar: assignment.projectImage,
          },
          timestamp: 'Just now',
          content:
            'Private workspace created for the assigned student and authorized NGO representative. This is a prototype state, not a backend record.',
        },
      ],
      dailyProgress: [],
      teamInvitations: [],
      githubConnected: false,
      githubRepository: undefined,
      githubEvents: [],
    };

    setAssignedWorkspaceProject(workspace);
    void loadWorkspaces();
  };

  // ==========================================
  // AUTH SESSION RESTORATION GUARD
  // ==========================================
  if (authLoading && isProtectedScreen) {
    return (
      <div className="min-h-screen bg-[#FAF9F6] text-[#183047] flex items-center justify-center">
        <div className="text-center space-y-2">
          <div className="w-8 h-8 border-2 border-[#183047]/20 border-t-[#183047] rounded-full animate-spin mx-auto" />
          <p className="text-sm font-medium text-[#183047]/70">Restoring session...</p>
        </div>
      </div>
    );
  }

  // ==========================================
  // AUTHORIZED WORKSPACE LIST
  // ==========================================
  if (currentScreen === 'my-workspaces') {
    return (
      <>
        <MyWorkspacesPage
          userRole={feedRole}
          workspaces={workspacesList}
          isLoading={workspacesLoading}
          error={workspacesError}
          onRetry={() => void loadWorkspaces()}
          onOpenWorkspace={(workspace) => {
            setAssignedWorkspaceProject(workspace);
            navigateWithHistory('workspace');
          }}
          onExploreProjects={() => setScreen('feed')}
          onOpenMessages={() => navigateWithHistory('messages')}
          onOpenProfile={() =>
            navigateWithHistory(feedRole === 'student' ? 'student-profile' : 'ngo-profile')
          }
        />
      </>
    );
  }

  // ==========================================
  // PRIVATE PROJECT TEAM WORKSPACE
  // ==========================================
  if (currentScreen === 'workspace') {
    const activeWorkspace = assignedWorkspaceProject || workspacesList[0];
    if (!activeWorkspace) {
      return (
        <>
          <MyWorkspacesPage
            userRole={feedRole}
            workspaces={workspacesList}
            isLoading={workspacesLoading}
            error={workspacesError}
            onRetry={() => void loadWorkspaces()}
            onOpenWorkspace={(workspace) => {
              setAssignedWorkspaceProject(workspace);
              navigateWithHistory('workspace');
            }}
            onExploreProjects={() => setScreen('feed')}
            onOpenMessages={() => navigateWithHistory('messages')}
            onOpenProfile={() =>
              navigateWithHistory(feedRole === 'student' ? 'student-profile' : 'ngo-profile')
            }
          />
        </>
      );
    }

    return (
      <>
        <ProjectWorkspacePage
          initialProject={activeWorkspace}
          userRole={feedRole}
          onToggleRole={() => setFeedRole((prev) => (prev === 'student' ? 'ngo' : 'student'))}
          onBackToFeed={() => setScreen('feed')}
          onNavigateMessages={() => navigateWithHistory('messages')}
          onStartCall={() => {
            setStartProjectCallOnMessages(true);
            navigateWithHistory('messages');
          }}
          onOpenStudentProfile={() => navigateWithHistory('student-profile')}
          onOpenNgoProfile={() => navigateWithHistory('ngo-profile')}
          onProjectChange={(updated) => {
            setAssignedWorkspaceProject(updated);
            setWorkspacesList((prev) => prev.map((w) => (w.id === updated.id ? updated : w)));
          }}
        />
      </>
    );
  }

  // ==========================================
  // DEDICATED FULL-PAGE MESSAGING INTERFACE
  // ==========================================
  if (currentScreen === 'messages') {
    return (
      <>
        <MessagesPage
          userRole={feedRole}
          onToggleRole={() => setFeedRole((prev) => (prev === 'student' ? 'ngo' : 'student'))}
          onNavigateFeed={() => setScreen('feed')}
          onOpenStudentProfile={(name) => {
            navigateWithHistory('student-profile');
          }}
          onOpenNgoProfile={(name) => {
            navigateWithHistory('ngo-profile');
          }}
          onOpenWorkspace={() => {
            navigateWithHistory('workspace');
          }}
          onProjectAssigned={handleProjectAssigned}
          autoStartProjectCall={startProjectCallOnMessages}
          onProjectCallStarted={() => setStartProjectCallOnMessages(false)}
          initialProjectTitle={assignedWorkspaceProject?.title}
        />
      </>
    );
  }

  // ==========================================
  // NGO — POST A PROBLEM FORM
  // ==========================================
  if (currentScreen === 'post-problem') {
    return (
      <>
        <PostProblemPage
          onBackToFeed={() => setScreen(previousScreen || 'feed')}
          onProjectPublished={handleProjectPublished}
          organizationName={authOrganization?.display_name}
          initialVerificationStatus={
            authOrganization?.verification_status === 'verified' ? 'verified' : 'pending'
          }
        />
      </>
    );
  }

  // ==========================================
  // STUDENT PORTFOLIO PROFILE
  // ==========================================
  if (currentScreen === 'student-profile') {
    return (
      <>
        <StudentProfilePage
          viewerRole={feedRole}
          onBack={() => setScreen(previousScreen || 'feed')}
          onOpenConversation={() => {
            navigateWithHistory('messages');
          }}
        />
      </>
    );
  }

  // ==========================================
  // NGO ORGANIZATION PROFILE
  // ==========================================
  if (currentScreen === 'ngo-profile') {
    return (
      <>
        <NgoProfilePage
          organizationId={selectedNgoOrgId}
          onBack={() => {
            setSelectedNgoOrgId(undefined);
            setScreen(previousScreen || 'feed');
          }}
          onSelectProject={(project) => {
            setSelectedProject(project);
            setPreviousScreen(currentScreen);
            navigate(`/projects/${project.id}`);
          }}
          onViewAllOrgProjects={() => {
            setSelectedNgoOrgId(undefined);
            setScreen('feed');
          }}
          onOpenConversation={() => {
            navigateWithHistory('messages');
          }}
        />
      </>
    );
  }

  // ==========================================
  // SHARED PROJECT FEED (INSTAGRAM-STYLE)
  // ==========================================
  if (currentScreen === 'feed') {
    return (
      <>
        <SharedProjectFeed
          userRole={feedRole}
          projects={projectsList}
          isLoading={projectsLoading}
          error={projectsError}
          onRetry={() => void loadInitialFeed()}
          hasMore={hasMoreProjects}
          isLoadingMore={loadingMoreProjects}
          onLoadMore={() => void handleLoadMoreProjects()}
          isAuthenticated={authenticatedUser !== null}
          canPostProblems={authenticatedUser?.role === 'ngo'}
          onToggleRole={() => setFeedRole((prev) => (prev === 'student' ? 'ngo' : 'student'))}
          onRequireStudentSignIn={() => handleOpenRoleModal('sign-in')}
          onNavigateHome={() => setScreen('home')}
          onSelectProject={(project) => {
            setSelectedProject(project);
            setPreviousScreen(currentScreen);
            navigate(`/projects/${project.id}`);
          }}
          savedProjectIds={savedProjectIds}
          onToggleSave={handleToggleSave}
          dismissedProjectIds={dismissedProjectIds}
          onDismissProject={handleDismissProject}
          onUndoDismissProject={handleUndoDismissProject}
          applications={applications}
          applicationsLoading={applicationsLoading}
          applicationsError={applicationsError}
          onRefreshApplications={() => void loadApplications()}
          onWorkspaceAssigned={() => {
            void loadApplications();
            void loadInitialFeed();
            void loadWorkspaces();
          }}
          onApplicationSubmitted={handleApplicationSubmitted}
          onNavigatePostProblem={() => navigateWithHistory('post-problem')}
          onNavigateStudentProfile={() => navigateWithHistory('student-profile')}
          onSelectNgoProfile={(_orgName, orgId) => {
            setSelectedNgoOrgId(orgId);
            navigateWithHistory('ngo-profile');
          }}
          onNavigateMessages={() => navigateWithHistory('messages')}
          onNavigateWorkspaces={() => navigateWithHistory('my-workspaces')}
        />
        {roleSelectionModal}
      </>
    );
  }

  // ==========================================
  // DEDICATED PROJECT DETAILS PAGE
  // ==========================================
  if (currentScreen === 'project-details') {
    return (
      <>
        <ProjectDetailsView
          project={selectedProject}
          userRole={feedRole}
          isSaved={savedProjectIds.includes(selectedProject.id)}
          existingApplication={
            applications.find(
              (a) => a.projectId === selectedProject.id && a.rawStatus !== 'withdrawn',
            ) ?? null
          }
          onToggleSave={handleToggleSave}
          onBackToFeed={() => setScreen('feed')}
          onApply={() => {
            if (!authenticatedUser) {
              handleOpenRoleModal('sign-in');
              return;
            }
            setDetailsApplyModalOpen(true);
          }}
          onSelectNgoProfile={() => {
            setSelectedNgoOrgId(selectedProject.organizationId);
            navigateWithHistory('ngo-profile');
          }}
        />

        {/* Quick Application Modal triggered from Details Page */}
        <QuickApplyModal
          isOpen={detailsApplyModalOpen}
          onClose={() => setDetailsApplyModalOpen(false)}
          project={selectedProject}
          existingApplication={
            applications.find(
              (a) => a.projectId === selectedProject.id && a.rawStatus !== 'withdrawn',
            ) ?? null
          }
          onApplicationSubmitted={(submission) => {
            handleApplicationSubmitted(submission);
          }}
          onOpenConversation={() => {
            setDetailsApplyModalOpen(false);
            navigateWithHistory('messages');
          }}
        />

        {roleSelectionModal}
      </>
    );
  }

  // ==========================================
  // AUTHENTICATION ROUTES (PRESERVED)
  // ==========================================
  if (currentScreen === 'student-login') {
    return (
      <>
        <StudentLogin
          onNavigateHome={() => setScreen('home')}
          onNavigateRegister={() => setCurrentScreen('student-register')}
          onNavigateNgoLogin={() => setCurrentScreen('ngo-login')}
          onNavigateForgotPassword={() => {
            setRecoveryRole('student');
            setCurrentScreen('forgot-password');
          }}
          onLoginSuccess={(name) => handleLoginSuccess(name, 'student')}
        />
      </>
    );
  }

  if (currentScreen === 'ngo-login') {
    return (
      <>
        <NgoLogin
          onNavigateHome={() => setScreen('home')}
          onNavigateRegister={() => setCurrentScreen('ngo-register')}
          onNavigateStudentLogin={() => setCurrentScreen('student-login')}
          onNavigateForgotPassword={() => {
            setRecoveryRole('ngo');
            setCurrentScreen('forgot-password');
          }}
          onLoginSuccess={(name) => handleLoginSuccess(name, 'ngo')}
        />
      </>
    );
  }

  if (currentScreen === 'student-register') {
    return (
      <>
        <StudentRegister
          onNavigateHome={() => setScreen('home')}
          onNavigateLogin={() => setCurrentScreen('student-login')}
          onNavigateNgoRegister={() => setCurrentScreen('ngo-register')}
          onRegistrationSuccess={handleStudentRegisterSuccess}
        />
      </>
    );
  }

  if (currentScreen === 'ngo-register') {
    return (
      <>
        <NgoRegister
          onNavigateHome={() => setScreen('home')}
          onNavigateLogin={() => setCurrentScreen('ngo-login')}
          onNavigateStudentRegister={() => setCurrentScreen('student-register')}
          onRegistrationSuccess={handleNgoRegisterSuccess}
        />
      </>
    );
  }

  if (currentScreen === 'student-email-verification') {
    return (
      <>
        <EmailVerificationScreen
          role="student"
          email={registeredStudent?.email || 'alex.chen@university.edu'}
          onNavigateHome={() => setScreen('home')}
          onVerified={() => setCurrentScreen('student-profile-completion-placeholder')}
        />
      </>
    );
  }

  if (currentScreen === 'ngo-email-verification') {
    return (
      <>
        <EmailVerificationScreen
          role="ngo"
          email={registeredNgo?.email || 'director@horizoncommunity.org'}
          onNavigateHome={() => setScreen('home')}
          onVerified={() => setCurrentScreen('ngo-verification-pending')}
        />
      </>
    );
  }

  if (currentScreen === 'student-profile-completion-placeholder') {
    return (
      <>
        <ProfileCompletionPlaceholder
          studentName={registeredStudent?.fullName || 'Student Volunteer'}
          onNavigateHome={() => setScreen('home')}
          onNavigateLogin={() => setCurrentScreen('student-login')}
        />
      </>
    );
  }

  if (currentScreen === 'ngo-verification-pending') {
    return (
      <>
        <NgoVerificationPending
          organizationName={registeredNgo?.organizationName || 'Horizon Community Services'}
          registrationNumber={registeredNgo?.registrationNumber || 'DL/2022/0123456'}
          onNavigateHome={() => setScreen('home')}
          onNavigateLogin={() => setCurrentScreen('ngo-login')}
        />
      </>
    );
  }

  if (currentScreen === 'forgot-password') {
    return (
      <>
        <ForgotPasswordScreen
          initialRole={recoveryRole}
          onNavigateHome={() => setScreen('home')}
          onNavigateLogin={(role) => setCurrentScreen(role === 'student' ? 'student-login' : 'ngo-login')}
          onResetRequested={handleResetRequested}
        />
      </>
    );
  }

  if (currentScreen === 'password-reset-sent') {
    return (
      <>
        <PasswordResetSentScreen
          email={recoveryEmail || 'alex.chen@university.edu'}
          role={recoveryRole}
          onNavigateHome={() => setScreen('home')}
          onNavigateLogin={(role) => setCurrentScreen(role === 'student' ? 'student-login' : 'ngo-login')}
        />
      </>
    );
  }

  if (currentScreen === 'student-dashboard-preview' || currentScreen === 'ngo-dashboard-preview') {
    return (
      <>
        <DashboardPreviewPlaceholder
          role={currentScreen === 'student-dashboard-preview' ? 'student' : 'ngo'}
          userName={authenticatedUser?.name || (currentScreen === 'student-dashboard-preview' ? 'Student Volunteer' : 'Partner Representative')}
          onSignOut={() => {
            void authLogout().then(() => {
              setScreen('home');
            });
          }}
          onNavigateHome={() => setScreen('feed')}
        />
      </>
    );
  }

  if (currentScreen === 'how-it-works') {
    return (
      <div className="min-h-screen bg-[#FAF9F6] text-[#183047] flex flex-col selection:bg-[#EDD7AE] selection:text-[#14334A]">
        <Navbar
          onOpenRoleModal={handleOpenRoleModal}
          activePath={activeSection}
          onNavigate={navigateToPublicPath}
        />
        <main className="flex-1 pt-20">
          <HowItWorksSection onLearnMore={() => setScreen('student-register')} />
        </main>
        <Footer onOpenPolicyModal={handleOpenPolicy} />
        {roleSelectionModal}
        <PolicyModal
          isOpen={policyModalOpen}
          onClose={() => setPolicyModalOpen(false)}
          policyName={selectedPolicy}
        />
      </div>
    );
  }

  if (currentScreen === 'about') {
    return (
      <div className="min-h-screen bg-[#FAF9F6] text-[#183047] flex flex-col selection:bg-[#EDD7AE] selection:text-[#14334A]">
        <Navbar
          onOpenRoleModal={handleOpenRoleModal}
          activePath={activeSection}
          onNavigate={navigateToPublicPath}
        />
        <main className="flex-1 pt-20">
          <BothSidesSection
            onStudentAction={() => setScreen('student-register')}
            onNgoAction={() => setScreen('ngo-register')}
          />
        </main>
        <Footer onOpenPolicyModal={handleOpenPolicy} />
        {roleSelectionModal}
        <PolicyModal
          isOpen={policyModalOpen}
          onClose={() => setPolicyModalOpen(false)}
          policyName={selectedPolicy}
        />
      </div>
    );
  }

  // ==========================================
  // ROUTE: MINIMAL PUBLIC HOMEPAGE
  // ==========================================
  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#183047] flex flex-col selection:bg-[#EDD7AE] selection:text-[#14334A]">
      <Navbar
        onOpenRoleModal={handleOpenRoleModal}
        activePath={activeSection}
        onNavigate={navigateToPublicPath}
      />

      <main className="flex-1">
        <HeroSection
          onJoinStudent={() => setScreen('student-register')}
          onRegisterNgo={() => setScreen('ngo-register')}
        />
      </main>

      {roleSelectionModal}
    </div>
  );
}
