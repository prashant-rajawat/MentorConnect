import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { CodeLanguage } from '../types/database';
import type { SessionParticipant } from '../types/session';
import type { UserRole } from '../types/user';
import type { SessionCodeState, SessionMessage } from '../types/workspace';
import { profileService } from './profileService';

export const workspaceService = {
  async listParticipants(sessionId: string): Promise<SessionParticipant[]> {
    if (!isSupabaseConfigured || !supabase) {
      throw new Error('Supabase is not configured.');
    }

    const { data, error } = await supabase
      .from('session_participants')
      .select('id, session_id, user_id, participant_role, joined_at, left_at, created_at')
      .eq('session_id', sessionId)
      .order('created_at', { ascending: true });

    if (error) {
      throw new Error(error.message);
    }

    const rows = data ?? [];
    const profilesById = await profileService.fetchProfilesByIds(rows.map((r) => r.user_id));

    return rows.map((row) => ({
      id: row.id,
      sessionId: row.session_id,
      userId: row.user_id,
      participantRole: row.participant_role,
      joinedAt: row.joined_at,
      leftAt: row.left_at,
      createdAt: row.created_at,
      profile: profilesById[row.user_id] ?? null,
    }));
  },

  async recordParticipantJoin(
    sessionId: string,
    userId: string,
    participantRole: UserRole
  ): Promise<SessionParticipant> {
    if (!isSupabaseConfigured || !supabase) {
      throw new Error('Supabase is not configured.');
    }

    const now = new Date().toISOString();

    const { data: existing, error: lookupError } = await supabase
      .from('session_participants')
      .select('id')
      .eq('session_id', sessionId)
      .eq('user_id', userId)
      .maybeSingle();

    if (lookupError) {
      throw new Error(lookupError.message);
    }

    if (existing) {
      const { data, error } = await supabase
        .from('session_participants')
        .update({
          joined_at: now,
          left_at: null,
        })
        .eq('id', existing.id)
        .select('id, session_id, user_id, participant_role, joined_at, left_at, created_at')
        .single();

      if (error || !data) {
        throw new Error(error?.message ?? 'Unable to update session attendance.');
      }

      return {
        id: data.id,
        sessionId: data.session_id,
        userId: data.user_id,
        participantRole: data.participant_role,
        joinedAt: data.joined_at,
        leftAt: data.left_at,
        createdAt: data.created_at,
      };
    }

    const { data, error } = await supabase
      .from('session_participants')
      .insert({
        session_id: sessionId,
        user_id: userId,
        participant_role: participantRole,
        joined_at: now,
      })
      .select('id, session_id, user_id, participant_role, joined_at, left_at, created_at')
      .single();

    if (error || !data) {
      throw new Error(error?.message ?? 'Unable to record session attendance.');
    }

    return {
      id: data.id,
      sessionId: data.session_id,
      userId: data.user_id,
      participantRole: data.participant_role,
      joinedAt: data.joined_at,
      leftAt: data.left_at,
      createdAt: data.created_at,
    };
  },

  async recordParticipantLeave(sessionId: string, userId: string): Promise<void> {
    if (!isSupabaseConfigured || !supabase) return;

    const { error } = await supabase
      .from('session_participants')
      .update({
        left_at: new Date().toISOString(),
      })
      .eq('session_id', sessionId)
      .eq('user_id', userId);

    if (error) {
      throw new Error(error.message);
    }
  },

  async listMessages(sessionId: string): Promise<SessionMessage[]> {
    if (!isSupabaseConfigured || !supabase) {
      throw new Error('Supabase is not configured.');
    }

    const { data, error } = await supabase
      .from('session_messages')
      .select('id, session_id, sender_id, message_type, content, metadata, created_at')
      .eq('session_id', sessionId)
      .order('created_at', { ascending: true });

    if (error) {
      throw new Error(error.message);
    }

    const rows = data ?? [];
    const profilesById = await profileService.fetchProfilesByIds(rows.map((r) => r.sender_id));

    return rows.map((row) => {
      const sender = profilesById[row.sender_id];
      return {
        id: row.id,
        sessionId: row.session_id,
        senderId: row.sender_id,
        senderName: sender?.displayName ?? 'Participant',
        senderRole: sender?.role ?? 'student',
        senderAvatarUrl: sender?.avatarUrl ?? null,
        messageType: row.message_type,
        content: row.content,
        metadata: row.metadata,
        createdAt: row.created_at,
      };
    });
  },

  async sendMessage(
    sessionId: string,
    senderId: string,
    content: string
  ): Promise<SessionMessage> {
    if (!isSupabaseConfigured || !supabase) {
      throw new Error('Supabase is not configured.');
    }

    const { data, error } = await supabase
      .from('session_messages')
      .insert({
        session_id: sessionId,
        sender_id: senderId,
        message_type: 'text',
        content: content.trim(),
        metadata: {},
      })
      .select('id, session_id, sender_id, message_type, content, metadata, created_at')
      .single();

    if (error || !data) {
      throw new Error(error?.message ?? 'Unable to send message.');
    }

    const profilesById = await profileService.fetchProfilesByIds([data.sender_id]);
    const sender = profilesById[data.sender_id];

    return {
      id: data.id,
      sessionId: data.session_id,
      senderId: data.sender_id,
      senderName: sender?.displayName ?? 'You',
      senderRole: sender?.role ?? 'student',
      senderAvatarUrl: sender?.avatarUrl ?? null,
      messageType: data.message_type,
      content: data.content,
      metadata: data.metadata,
      createdAt: data.created_at,
    };
  },

  async getSessionCode(sessionId: string): Promise<SessionCodeState | null> {
    if (!isSupabaseConfigured || !supabase) {
      throw new Error('Supabase is not configured.');
    }

    const { data, error } = await supabase
      .from('session_code')
      .select('session_id, language, code, updated_by, updated_at')
      .eq('session_id', sessionId)
      .maybeSingle();

    if (error) {
      throw new Error(error.message);
    }

    if (!data) {
      return null;
    }

    const normalizedLanguage: CodeLanguage =
      data.language === 'python' ? 'python' : 'javascript';

    return {
      sessionId: data.session_id,
      language: normalizedLanguage,
      code: data.code,
      updatedBy: data.updated_by,
      updatedAt: data.updated_at,
    };
  },

  async saveSessionCode(
    sessionId: string,
    language: CodeLanguage,
    code: string,
    updatedBy: string
  ): Promise<SessionCodeState> {
    if (!isSupabaseConfigured || !supabase) {
      throw new Error('Supabase is not configured.');
    }

    const safeLanguage: CodeLanguage = language === 'python' ? 'python' : 'javascript';

    const { data, error } = await supabase
      .from('session_code')
      .upsert(
        {
          session_id: sessionId,
          language: safeLanguage,
          code,
          updated_by: updatedBy,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'session_id' }
      )
      .select('session_id, language, code, updated_by, updated_at')
      .single();

    if (error || !data) {
      throw new Error(error?.message ?? 'Unable to save session code.');
    }

    return {
      sessionId: data.session_id,
      language: data.language === 'python' ? 'python' : 'javascript',
      code: data.code,
      updatedBy: data.updated_by,
      updatedAt: data.updated_at,
    };
  },
};
