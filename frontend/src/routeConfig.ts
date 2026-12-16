import { AppScreen } from './types';

export const PATH_FOR_SCREEN: Record<AppScreen, string> = {
  home: '/',
  'how-it-works': '/how-it-works',
  about: '/about',
  terms: '/terms',
  privacy: '/privacy',
  feed: '/explore',
  'project-details': '/projects/detail',
  'my-workspaces': '/workspaces',
  workspace: '/workspace',
  messages: '/messages',
  'post-problem': '/post-problem',
  'my-projects': '/my-projects',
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
  'reset-password': '/reset-password',
  'student-dashboard-preview': '/student/dashboard',
  'ngo-dashboard-preview': '/ngo/dashboard',
};

export function screenForPath(pathname: string): AppScreen {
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
    case '/my-projects':
      return 'my-projects';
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
    case '/reset-password':
      return 'reset-password';
    case '/student/dashboard':
      return 'student-dashboard-preview';
    case '/ngo/dashboard':
      return 'ngo-dashboard-preview';
    case '/how-it-works':
      return 'how-it-works';
    case '/about':
      return 'about';
    case '/terms':
      return 'terms';
    case '/privacy':
      return 'privacy';
    default:
      return 'home';
  }
}
