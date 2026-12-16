import type { Session, User } from '@supabase/supabase-js';
import type { UserProfile, UserRole } from './user';

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface RegisterPayload {
  displayName: string;
  email: string;
  password: string;
  confirmPassword: string;
  role: UserRole;
}

export interface AuthResult {
  success: boolean;
  message: string;
  requiresEmailConfirmation?: boolean;
}

export interface AuthState {
  user: User | null;
  session: Session | null;
  profile: UserProfile | null;
  loading: boolean;
  isSupabaseConfigured: boolean;
  isPasswordRecovery: boolean;
}
