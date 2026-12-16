import { createContext, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { authService } from '../services/authService';
import type { AuthResult, AuthState, LoginCredentials, RegisterPayload } from '../types/auth';

interface AuthContextValue extends AuthState {
  signIn: (credentials: LoginCredentials) => Promise<AuthResult>;
  signUp: (payload: RegisterPayload) => Promise<AuthResult>;
  signOut: () => Promise<void>;
  requestPasswordReset: (email: string) => Promise<AuthResult>;
  updatePassword: (newPassword: string) => Promise<AuthResult>;
  refreshProfile: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({
    user: null,
    session: null,
    profile: null,
    loading: isSupabaseConfigured,
    isSupabaseConfigured,
    isPasswordRecovery: false,
  });

  const loadProfileForUser = useCallback(async (userId: string) => {
    const profile = await authService.fetchProfile(userId);
    setState((prev) => ({ ...prev, profile }));
    return profile;
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setState((prev) => ({ ...prev, loading: false }));
      return;
    }

    let active = true;

    supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return;
      const currentSession = data.session;
      const currentUser = currentSession?.user ?? null;
      const profile = currentUser ? await authService.fetchProfile(currentUser.id) : null;

      if (!active) return;
      setState((prev) => ({
        ...prev,
        user: currentUser,
        session: currentSession,
        profile,
        loading: false,
        isSupabaseConfigured: true,
      }));
    });

    const { data: subscription } = supabase.auth.onAuthStateChange(async (event, nextSession) => {
      const nextUser = nextSession?.user ?? null;
      const profile = nextUser ? await authService.fetchProfile(nextUser.id) : null;
      setState((prev) => ({
        user: nextUser,
        session: nextSession,
        profile,
        loading: false,
        isSupabaseConfigured: true,
        isPasswordRecovery:
          event === 'PASSWORD_RECOVERY'
            ? true
            : event === 'SIGNED_OUT' || event === 'USER_UPDATED'
              ? false
              : prev.isPasswordRecovery,
      }));
    });

    return () => {
      active = false;
      subscription.subscription.unsubscribe();
    };
  }, []);

  const signIn = useCallback(async (credentials: LoginCredentials) => {
    return authService.signIn(credentials);
  }, []);

  const signUp = useCallback(async (payload: RegisterPayload) => {
    return authService.signUp(payload);
  }, []);

  const signOut = useCallback(async () => {
    await authService.signOut();
  }, []);

  const requestPasswordReset = useCallback(async (email: string) => {
    return authService.requestPasswordReset(email);
  }, []);

  const updatePassword = useCallback(async (newPassword: string) => {
    return authService.updatePassword(newPassword);
  }, []);

  const refreshProfile = useCallback(async () => {
    if (state.user) {
      await loadProfileForUser(state.user.id);
    }
  }, [state.user, loadProfileForUser]);

  const value = useMemo<AuthContextValue>(
    () => ({
      ...state,
      signIn,
      signUp,
      signOut,
      requestPasswordReset,
      updatePassword,
      refreshProfile,
    }),
    [state, signIn, signUp, signOut, requestPasswordReset, updatePassword, refreshProfile]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
