import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { Database } from '../types/database';
import type { ProfileUpdateInput, UserProfile } from '../types/user';
import {
  CORE_PROFILE_COLUMNS,
  EXTENDED_PROFILE_COLUMNS,
  isMissingProfileColumnError,
  mapProfileRow,
} from './authService';

type ProfileRow = Database['public']['Tables']['profiles']['Row'];

const ALLOWED_AVATAR_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_AVATAR_BYTES = 2 * 1024 * 1024;

export const profileService = {
  async updateProfile(userId: string, updates: ProfileUpdateInput): Promise<UserProfile> {
    if (!isSupabaseConfigured || !supabase) {
      throw new Error('Supabase is not configured. Cannot save profile changes.');
    }

    const basePayload: Database['public']['Tables']['profiles']['Update'] = {
      display_name: updates.displayName.trim(),
      bio: updates.bio.trim(),
      timezone: updates.timezone.trim() || 'UTC',
      skills: updates.skills,
      updated_at: new Date().toISOString(),
    };

    if (updates.avatarUrl !== undefined) {
      basePayload.avatar_url = updates.avatarUrl;
    }

    const extendedPayload: Database['public']['Tables']['profiles']['Update'] = {
      ...basePayload,
      ...(updates.headline !== undefined ? { headline: updates.headline.trim() || null } : {}),
      ...(updates.expertise !== undefined ? { expertise: updates.expertise } : {}),
      ...(updates.yearsExperience !== undefined
        ? { years_experience: updates.yearsExperience }
        : {}),
      ...(updates.availabilityNotes !== undefined
        ? { availability_notes: updates.availabilityNotes.trim() || null }
        : {}),
      ...(updates.isDiscoverable !== undefined
        ? { is_discoverable: updates.isDiscoverable }
        : {}),
    };

    const extResult = await supabase
      .from('profiles')
      .update(extendedPayload)
      .eq('id', userId)
      .select(EXTENDED_PROFILE_COLUMNS)
      .single();

    if (!extResult.error && extResult.data) {
      return mapProfileRow(extResult.data as ProfileRow);
    }

    if (extResult.error && isMissingProfileColumnError(extResult.error)) {
      const coreResult = await supabase
        .from('profiles')
        .update(basePayload)
        .eq('id', userId)
        .select(CORE_PROFILE_COLUMNS)
        .single();

      if (coreResult.error || !coreResult.data) {
        throw new Error(coreResult.error?.message ?? 'Unable to update your profile.');
      }
      return mapProfileRow(coreResult.data as ProfileRow);
    }

    throw new Error(extResult.error?.message ?? 'Unable to update your profile.');
  },

  async uploadAvatar(userId: string, file: File): Promise<string> {
    if (!isSupabaseConfigured || !supabase) {
      throw new Error('Supabase is not configured.');
    }

    if (!ALLOWED_AVATAR_MIME_TYPES.has(file.type)) {
      throw new Error('Please upload a JPG, PNG, or WEBP image.');
    }

    if (file.size > MAX_AVATAR_BYTES) {
      throw new Error('Profile photo must be 2 MB or smaller.');
    }

    const ext =
      file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
    const filePath = `${userId}/avatar-${Date.now()}.${ext}`;

    const { error: uploadError } = await supabase.storage
      .from('avatars')
      .upload(filePath, file, {
        cacheControl: '3600',
        contentType: file.type,
        upsert: true,
      });

    if (uploadError) {
      const lower = uploadError.message.toLowerCase();
      if (lower.includes('bucket') || lower.includes('not found') || lower.includes('row-level')) {
        throw new Error(
          'Avatar storage bucket "avatars" is not configured yet. Apply the Supabase migration in backend/supabase/migrations/20261215_mentorconnect_complete.sql.'
        );
      }
      throw new Error(uploadError.message);
    }

    const { data: publicUrlData } = supabase.storage.from('avatars').getPublicUrl(filePath);
    const avatarUrl = publicUrlData.publicUrl;

    const { error: profileError } = await supabase
      .from('profiles')
      .update({
        avatar_url: avatarUrl,
        updated_at: new Date().toISOString(),
      })
      .eq('id', userId);

    if (profileError) {
      throw new Error(profileError.message);
    }

    return avatarUrl;
  },

  async removeAvatar(userId: string): Promise<void> {
    if (!isSupabaseConfigured || !supabase) {
      throw new Error('Supabase is not configured.');
    }

    const { error } = await supabase
      .from('profiles')
      .update({
        avatar_url: null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', userId);

    if (error) {
      throw new Error(error.message);
    }
  },

  async listStudentProfiles(): Promise<UserProfile[]> {
    if (!isSupabaseConfigured || !supabase) {
      return [];
    }

    const extRes = await supabase
      .from('profiles')
      .select(EXTENDED_PROFILE_COLUMNS)
      .eq('role', 'student')
      .order('display_name', { ascending: true });

    if (!extRes.error && extRes.data) {
      return (extRes.data as ProfileRow[]).map(mapProfileRow);
    }

    if (extRes.error && isMissingProfileColumnError(extRes.error)) {
      const coreRes = await supabase
        .from('profiles')
        .select(CORE_PROFILE_COLUMNS)
        .eq('role', 'student')
        .order('display_name', { ascending: true });

      if (coreRes.error) {
        throw new Error(coreRes.error.message);
      }
      return (coreRes.data as ProfileRow[] ?? []).map(mapProfileRow);
    }

    throw new Error(extRes.error?.message ?? 'Unable to load student profiles.');
  },

  async fetchProfilesByIds(userIds: string[]): Promise<Record<string, UserProfile>> {
    if (!isSupabaseConfigured || !supabase || userIds.length === 0) {
      return {};
    }

    const uniqueIds = Array.from(new Set(userIds));
    const extRes = await supabase
      .from('profiles')
      .select(EXTENDED_PROFILE_COLUMNS)
      .in('id', uniqueIds);

    let rows: ProfileRow[] = [];
    if (!extRes.error && extRes.data) {
      rows = extRes.data as ProfileRow[];
    } else if (extRes.error && isMissingProfileColumnError(extRes.error)) {
      const coreRes = await supabase
        .from('profiles')
        .select(CORE_PROFILE_COLUMNS)
        .in('id', uniqueIds);
      if (coreRes.error || !coreRes.data) {
        return {};
      }
      rows = coreRes.data as ProfileRow[];
    } else {
      return {};
    }

    const map: Record<string, UserProfile> = {};
    for (const row of rows) {
      map[row.id] = mapProfileRow(row);
    }
    return map;
  },
};
