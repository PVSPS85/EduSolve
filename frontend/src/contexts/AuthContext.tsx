import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Session, User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { authService, ResolvedProfileState, ResolvedUserRole } from '../services/authService';

interface AuthContextValue {
  user: User | null;
  session: Session | null;
  role: ResolvedUserRole;
  displayName: string;
  profile: ResolvedProfileState['studentProfile'];
  organization: ResolvedProfileState['organization'];
  profileCompleted: boolean;
  isLoading: boolean;
  isPasswordRecovery: boolean;
  error: string | null;
  loginWithPassword: (
    email: string,
    password: string,
    expectedRole?: 'student' | 'ngo',
    captchaToken?: string,
  ) => Promise<ResolvedProfileState>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  clearPasswordRecovery: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [resolved, setResolved] = useState<ResolvedProfileState>({
    role: null,
    displayName: '',
    profileCompleted: false,
    studentProfile: null,
    organization: null,
  });
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const loadProfileForSession = useCallback(async (activeSession: Session | null) => {
    if (!activeSession?.user) {
      setUser(null);
      setSession(null);
      setResolved({
        role: null,
        displayName: '',
        profileCompleted: false,
        studentProfile: null,
        organization: null,
      });
      return;
    }

    setSession(activeSession);
    setUser(activeSession.user);
    try {
      const profileState = await authService.resolveUserRoleAndProfile(activeSession.user);
      setResolved(profileState);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load user profile.');
    }
  }, []);

  useEffect(() => {
    let mounted = true;

    const initSession = async () => {
      try {
        const { data, error: sessionErr } = await supabase.auth.getSession();
        if (sessionErr) throw sessionErr;
        if (mounted) {
          await loadProfileForSession(data.session);
        }
      } catch (err) {
        if (mounted) {
          setError(err instanceof Error ? err.message : 'Session restoration failed.');
        }
      } finally {
        if (mounted) {
          setIsLoading(false);
        }
      }
    };

    initSession();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, newSession) => {
      if (!mounted) return;
      if (event === 'PASSWORD_RECOVERY') {
        setIsPasswordRecovery(true);
      }
      if (event === 'TOKEN_REFRESHED') {
        // Keep current page, role, and profile intact during silent token refresh
        if (newSession) {
          setSession(newSession);
          setUser(newSession.user);
        }
        return;
      }
      await loadProfileForSession(newSession);
      setIsLoading(false);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [loadProfileForSession]);

  const loginWithPassword = useCallback(
    async (
      email: string,
      password: string,
      expectedRole?: 'student' | 'ngo',
      captchaToken?: string,
    ) => {
      const res = await authService.signInWithPassword(
        email,
        password,
        expectedRole,
        captchaToken,
      );
      setSession(res.session);
      setUser(res.user);
      setResolved(res.resolved);
      setError(null);
      return res.resolved;
    },
    [],
  );

  const logout = useCallback(async () => {
    await authService.logout();
    setSession(null);
    setUser(null);
    setIsPasswordRecovery(false);
    setResolved({
      role: null,
      displayName: '',
      profileCompleted: false,
      studentProfile: null,
      organization: null,
    });
  }, []);

  const refreshProfile = useCallback(async () => {
    const { data } = await supabase.auth.getSession();
    await loadProfileForSession(data.session);
  }, [loadProfileForSession]);

  const clearPasswordRecovery = useCallback(() => {
    setIsPasswordRecovery(false);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        role: resolved.role,
        displayName: resolved.displayName,
        profile: resolved.studentProfile,
        organization: resolved.organization,
        profileCompleted: resolved.profileCompleted,
        isLoading,
        isPasswordRecovery,
        error,
        loginWithPassword,
        logout,
        refreshProfile,
        clearPasswordRecovery,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider.');
  }
  return ctx;
}
