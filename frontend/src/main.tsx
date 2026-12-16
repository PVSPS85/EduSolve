import React from 'react';
import ReactDOM from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router';
import App from './App';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import './index.css';

const router = createBrowserRouter([
  {
    path: '*',
    Component: App,
  },
]);

function DemoDataBadge() {
  const { user } = useAuth();
  const isDemoMode =
    import.meta.env.VITE_DEMO_MODE === 'true' ||
    Boolean(user?.email?.endsWith('@demo.edusolve.test'));

  if (!isDemoMode) return null;

  return (
    <div
      role="status"
      aria-label="Presentation demo data active"
      className="fixed bottom-3 right-3 z-50 pointer-events-none select-none inline-flex items-center gap-1.5 rounded-full bg-[#FAF3E5]/95 border border-[#EDD7AE] px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[#836527] shadow-sm backdrop-blur-xs"
    >
      <span className="h-1.5 w-1.5 rounded-full bg-[#A57E59]" />
      <span>DEMO DATA · Fictional Presentation Profiles</span>
    </div>
  );
}

const rootElement = document.getElementById('root');

if (rootElement) {
  const root = ReactDOM.createRoot(rootElement);
  root.render(
    <React.StrictMode>
      <AuthProvider>
        <RouterProvider router={router} />
        <DemoDataBadge />
      </AuthProvider>
    </React.StrictMode>,
  );
}
