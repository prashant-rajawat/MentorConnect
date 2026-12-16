import { getAppOrigin } from '../lib/runtimeConfig';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { AuthResult, LoginCredentials, RegisterPayload } from '../types/auth';
import type { Database } from '../types/database';
import type { UserProfile } from '../types/user';

const UNCONFIGURED_AUTH_MESSAGE =
  'Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your environment.';

export const CORE_PROFILE_COLUMNS =
  'id, role, display_name, bio, avatar_url, timezone, skills, created_at, updated_at';

export const EXTENDED_PROFILE_COLUMNS =
  'id, role, display_name, bio, avatar_url, timezone, skills, headline, expertise, years_experience, availability_notes, is_discoverable, created_at, updated_at';

type ProfileRow = Database['public']['Tables']['profiles']['Row'];

export function isMissingProfileColumnError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  const code = error.code ?? '';
  const message = (error.message ?? '').toLowerCase();
  return (
    code === '42703' ||
    code === 'PGRST204' ||
    message.includes('does not exist') ||
    message.includes('could not find the')
  );
}

export function mapProfileRow(row: ProfileRow): UserProfile {
  return {
    id: row.id,
    role: row.role,
    displayName: row.display_name,
    bio: row.bio ?? '',
    avatarUrl: row.avatar_url ?? null,
    timezone: row.timezone ?? 'UTC',
    skills: row.skills ?? [],
    headline: row.headline ?? '',
    expertise: row.expertise ?? [],
    yearsExperience: typeof row.years_experience === 'number' ? row.years_experience : null,
    availabilityNotes: row.availability_notes ?? '',
    isDiscoverable: row.is_discoverable !== false,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapSupabaseAuthError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('invalid login credentials')) {
    return 'Incorrect email or password. Please verify your credentials and try again.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Please verify your email address from your inbox before signing in.';
  }
  if (lower.includes('user already registered')) {
    return 'An account with this email already exists. Try logging in instead.';
  }
  return message;
}

export const authService = {
  async signIn(credentials: LoginCredentials): Promise<AuthResult> {
    if (!isSupabaseConfigured || !supabase) {
      return {
        success: false,
        message: UNCONFIGURED_AUTH_MESSAGE,
      };
    }

    const { error } = await supabase.auth.signInWithPassword({
      email: credentials.email.trim(),
      password: credentials.password,
    });

    if (error) {
      return {
        success: false,
        message: mapSupabaseAuthError(error.message),
      };
    }

    return {
      success: true,
      message: 'Signed in successfully.',
    };
  },

  async signUp(payload: RegisterPayload): Promise<AuthResult> {
    if (!isSupabaseConfigured || !supabase) {
      return {
        success: false,
        message: UNCONFIGURED_AUTH_MESSAGE,
      };
    }

    const { data, error } = await supabase.auth.signUp({
      email: payload.email.trim(),
      password: payload.password,
      options: {
        emailRedirectTo: `${getAppOrigin()}/login`,
        data: {
          role: payload.role,
          display_name: payload.displayName.trim(),
        },
      },
    });

    if (error) {
      return {
        success: false,
        message: mapSupabaseAuthError(error.message),
      };
    }

    if (data.user && !data.session) {
      return {
        success: true,
        requiresEmailConfirmation: true,
        message:
          'Account created. Check your email inbox to confirm your MentorConnect account before logging in.',
      };
    }

    return {
      success: true,
      message: 'Account created and signed in.',
    };
  },

  async signOut(): Promise<{ error: string | null }> {
    if (!isSupabaseConfigured || !supabase) {
      return { error: null };
    }
    const { error } = await supabase.auth.signOut();
    return { error: error ? error.message : null };
  },

  async requestPasswordReset(email: string): Promise<AuthResult> {
    if (!isSupabaseConfigured || !supabase) {
      return {
        success: false,
        message: UNCONFIGURED_AUTH_MESSAGE,
      };
    }

    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${getAppOrigin()}/reset-password`,
    });

    if (error) {
      return {
        success: false,
        message: mapSupabaseAuthError(error.message),
      };
    }

    return {
      success: true,
      message:
        'If an account matches that email, a password reset link has been sent to your inbox.',
    };
  },

  async updatePassword(newPassword: string): Promise<AuthResult> {
    if (!isSupabaseConfigured || !supabase) {
      return {
        success: false,
        message: UNCONFIGURED_AUTH_MESSAGE,
      };
    }

    const { error } = await supabase.auth.updateUser({
      password: newPassword,
    });

    if (error) {
      return {
        success: false,
        message: mapSupabaseAuthError(error.message),
      };
    }

    return {
      success: true,
      message: 'Your password has been updated.',
    };
  },

  async fetchProfile(userId: string): Promise<UserProfile | null> {
    if (!isSupabaseConfigured || !supabase) return null;

    for (let attempt = 0; attempt < 3; attempt += 1) {
      const extResult = await supabase
        .from('profiles')
        .select(EXTENDED_PROFILE_COLUMNS)
        .eq('id', userId)
        .maybeSingle();

      if (!extResult.error && extResult.data) {
        return mapProfileRow(extResult.data as ProfileRow);
      }

      if (extResult.error && isMissingProfileColumnError(extResult.error)) {
        const coreResult = await supabase
          .from('profiles')
          .select(CORE_PROFILE_COLUMNS)
          .eq('id', userId)
          .maybeSingle();

        if (!coreResult.error && coreResult.data) {
          return mapProfileRow(coreResult.data as ProfileRow);
        }
        if (coreResult.error) {
          return null;
        }
      } else if (extResult.error) {
        return null;
      }

      await new Promise((resolve) => window.setTimeout(resolve, 250));
    }

    return null;
  },
};
