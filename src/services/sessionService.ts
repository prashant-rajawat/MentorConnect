import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { Database } from '../types/database';
import type {
  CreateSessionInput,
  MentorshipSession,
  SessionFeedback,
  SessionJoinValidationResult,
  UpdateSessionInput,
} from '../types/session';
import { profileService } from './profileService';

type SessionRow = Database['public']['Tables']['mentorship_sessions']['Row'];

function mapSessionRow(
  row: SessionRow,
  profilesById: Record<string, MentorshipSession['mentor']>
): MentorshipSession {
  return {
    id: row.id,
    mentorId: row.mentor_id,
    studentId: row.student_id,
    title: row.title,
    description: row.description ?? '',
    scheduledStart: row.scheduled_start,
    scheduledEnd: row.scheduled_end,
    status: row.status,
    completedAt: row.completed_at ?? null,
    endedBy: row.ended_by ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    mentor: profilesById[row.mentor_id] ?? null,
    student: profilesById[row.student_id] ?? null,
  };
}

function getApiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_URL?.trim() ?? '';
  if (configured.length > 0) {
    return configured.replace(/\/$/, '');
  }
  return '';
}

function assertValidTimeRange(scheduledStart: string, scheduledEnd: string) {
  const startDate = new Date(scheduledStart);
  const endDate = new Date(scheduledEnd);
  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
    throw new Error('Please provide valid start and end timestamps.');
  }
  if (endDate.getTime() <= startDate.getTime()) {
    throw new Error('End time must be after start time.');
  }
  return {
    startIso: startDate.toISOString(),
    endIso: endDate.toISOString(),
  };
}

async function notifySessionChange(
  sessionId: string,
  eventType: 'session_scheduled' | 'session_rescheduled' | 'session_cancelled'
): Promise<void> {
  if (!supabase) return;
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) return;

  await fetch(`${getApiBaseUrl()}/api/sessions/${encodeURIComponent(sessionId)}/notify`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ eventType }),
  }).catch(() => {
    // Non-blocking real-time notification relay
  });
}

export const sessionService = {
  async listSessionsForUser(userId: string): Promise<MentorshipSession[]> {
    if (!isSupabaseConfigured || !supabase) {
      throw new Error('Supabase is not configured.');
    }

    const { data, error } = await supabase
      .from('mentorship_sessions')
      .select(
        'id, mentor_id, student_id, title, description, scheduled_start, scheduled_end, status, created_at, updated_at'
      )
      .or(`mentor_id.eq.${userId},student_id.eq.${userId}`)
      .order('scheduled_start', { ascending: true });

    if (error) {
      throw new Error(error.message);
    }

    const rows = data ?? [];
    const userIds = rows.flatMap((row) => [row.mentor_id, row.student_id]);
    const profilesById = await profileService.fetchProfilesByIds(userIds);

    return rows.map((row) => mapSessionRow(row, profilesById));
  },

  async getSessionById(sessionId: string): Promise<MentorshipSession | null> {
    if (!isSupabaseConfigured || !supabase) {
      throw new Error('Supabase is not configured.');
    }

    const { data, error } = await supabase
      .from('mentorship_sessions')
      .select(
        'id, mentor_id, student_id, title, description, scheduled_start, scheduled_end, status, created_at, updated_at'
      )
      .eq('id', sessionId)
      .maybeSingle();

    if (error) {
      throw new Error(error.message);
    }

    if (!data) {
      return null;
    }

    const profilesById = await profileService.fetchProfilesByIds([data.mentor_id, data.student_id]);
    return mapSessionRow(data, profilesById);
  },

  async createSession(input: CreateSessionInput): Promise<MentorshipSession> {
    if (!isSupabaseConfigured || !supabase) {
      throw new Error('Supabase is not configured.');
    }

    // Derive mentor_id strictly from the authenticated Supabase Auth user
    const { data: authData, error: authError } = await supabase.auth.getUser();
    if (authError || !authData.user) {
      throw new Error('You must be signed in as a mentor to schedule a session.');
    }

    const { startIso, endIso } = assertValidTimeRange(input.scheduledStart, input.scheduledEnd);

    const { data, error } = await supabase
      .from('mentorship_sessions')
      .insert({
        mentor_id: authData.user.id,
        student_id: input.studentId,
        title: input.title.trim(),
        description: input.description.trim() || null,
        scheduled_start: startIso,
        scheduled_end: endIso,
      })
      .select(
        'id, mentor_id, student_id, title, description, scheduled_start, scheduled_end, status, created_at, updated_at'
      )
      .single();

    if (error || !data) {
      throw new Error(error?.message ?? 'Unable to schedule session.');
    }

    void notifySessionChange(data.id, 'session_scheduled');

    const profilesById = await profileService.fetchProfilesByIds([data.mentor_id, data.student_id]);
    return mapSessionRow(data, profilesById);
  },

  async updateSession(
    sessionId: string,
    input: UpdateSessionInput
  ): Promise<MentorshipSession> {
    if (!isSupabaseConfigured || !supabase) {
      throw new Error('Supabase is not configured.');
    }

    const { data: authData, error: authError } = await supabase.auth.getUser();
    if (authError || !authData.user) {
      throw new Error('Authentication required to update a mentorship session.');
    }

    const { startIso, endIso } = assertValidTimeRange(input.scheduledStart, input.scheduledEnd);

    const updatePayload: Database['public']['Tables']['mentorship_sessions']['Update'] = {
      title: input.title.trim(),
      description: input.description.trim() || null,
      scheduled_start: startIso,
      scheduled_end: endIso,
      updated_at: new Date().toISOString(),
    };

    if (input.studentId) {
      updatePayload.student_id = input.studentId;
    }

    const { data, error } = await supabase
      .from('mentorship_sessions')
      .update(updatePayload)
      .eq('id', sessionId)
      .eq('mentor_id', authData.user.id)
      .select(
        'id, mentor_id, student_id, title, description, scheduled_start, scheduled_end, status, created_at, updated_at'
      )
      .single();

    if (error || !data) {
      throw new Error(error?.message ?? 'Unable to update session details.');
    }

    void notifySessionChange(data.id, 'session_rescheduled');

    const profilesById = await profileService.fetchProfilesByIds([data.mentor_id, data.student_id]);
    return mapSessionRow(data, profilesById);
  },

  async cancelSession(sessionId: string): Promise<MentorshipSession> {
    if (!isSupabaseConfigured || !supabase) {
      throw new Error('Supabase is not configured.');
    }

    const { data: authData, error: authError } = await supabase.auth.getUser();
    if (authError || !authData.user) {
      throw new Error('Authentication required to cancel a mentorship session.');
    }

    const { data, error } = await supabase
      .from('mentorship_sessions')
      .update({
        status: 'cancelled',
        updated_at: new Date().toISOString(),
      })
      .eq('id', sessionId)
      .eq('mentor_id', authData.user.id)
      .select(
        'id, mentor_id, student_id, title, description, scheduled_start, scheduled_end, status, created_at, updated_at'
      )
      .single();

    if (error || !data) {
      throw new Error(error?.message ?? 'Unable to cancel mentorship session.');
    }

    void notifySessionChange(data.id, 'session_cancelled');

    const profilesById = await profileService.fetchProfilesByIds([data.mentor_id, data.student_id]);
    return mapSessionRow(data, profilesById);
  },

  async endSession(sessionId: string, accessToken: string): Promise<{ completedAt: string }> {
    const response = await fetch(
      `${getApiBaseUrl()}/api/sessions/${encodeURIComponent(sessionId)}/end`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
      }
    );

    const payload = (await response.json().catch(() => ({}))) as {
      error?: string;
      completedAt?: string;
    };

    if (!response.ok) {
      throw new Error(payload.error ?? 'Unable to end this mentorship session.');
    }

    return {
      completedAt: payload.completedAt ?? new Date().toISOString(),
    };
  },

  async getSessionFeedback(
    sessionId: string,
    accessToken: string
  ): Promise<{ feedback: SessionFeedback[]; migrationRequired: boolean }> {
    const response = await fetch(
      `${getApiBaseUrl()}/api/sessions/${encodeURIComponent(sessionId)}/feedback`,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      }
    );

    const payload = (await response.json().catch(() => ({}))) as {
      feedback?: SessionFeedback[];
      migrationRequired?: boolean;
      error?: string;
    };

    if (!response.ok) {
      throw new Error(payload.error ?? 'Unable to load session feedback.');
    }

    return {
      feedback: payload.feedback ?? [],
      migrationRequired: Boolean(payload.migrationRequired),
    };
  },

  async submitSessionFeedback(
    sessionId: string,
    accessToken: string,
    rating: number,
    comment: string
  ): Promise<SessionFeedback> {
    const response = await fetch(
      `${getApiBaseUrl()}/api/sessions/${encodeURIComponent(sessionId)}/feedback`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ rating, comment }),
      }
    );

    const payload = (await response.json().catch(() => ({}))) as {
      feedback?: SessionFeedback;
      error?: string;
    };

    if (!response.ok || !payload.feedback) {
      throw new Error(payload.error ?? 'Unable to submit session feedback.');
    }

    return payload.feedback;
  },

  async listReceivedFeedback(accessToken: string): Promise<{
    feedback: SessionFeedback[];
    averageRating: number | null;
    totalCount: number;
    migrationRequired: boolean;
  }> {
    const response = await fetch(`${getApiBaseUrl()}/api/sessions/feedback/received`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });

    const payload = (await response.json().catch(() => ({}))) as {
      feedback?: SessionFeedback[];
      averageRating?: number | null;
      totalCount?: number;
      migrationRequired?: boolean;
      error?: string;
    };

    if (!response.ok) {
      throw new Error(payload.error ?? 'Unable to load received feedback.');
    }

    return {
      feedback: payload.feedback ?? [],
      averageRating: payload.averageRating ?? null,
      totalCount: payload.totalCount ?? 0,
      migrationRequired: Boolean(payload.migrationRequired),
    };
  },

  async validateAndJoinSession(
    sessionId: string,
    accessToken: string
  ): Promise<SessionJoinValidationResult> {
    const response = await fetch(
      `${getApiBaseUrl()}/api/sessions/${encodeURIComponent(sessionId)}/join`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
      }
    );

    const payload = (await response.json().catch(() => ({}))) as {
      allowed?: boolean;
      canJoinActive?: boolean;
      readOnly?: boolean;
      reason?: string;
      error?: string;
      participantRole?: 'mentor' | 'student';
      status?: string;
    };

    if (!response.ok) {
      return {
        allowed: false,
        canJoinActive: false,
        readOnly: false,
        reason: payload.error ?? payload.reason ?? 'You are not authorized to join this session.',
      };
    }

    return {
      allowed: Boolean(payload.allowed),
      canJoinActive: Boolean(payload.canJoinActive),
      readOnly: Boolean(payload.readOnly),
      reason: payload.reason,
      participantRole: payload.participantRole,
      status: payload.status,
    };
  },

  async leaveSessionOnBackend(
    sessionId: string,
    accessToken: string,
    keepalive = false
  ): Promise<void> {
    await fetch(`${getApiBaseUrl()}/api/sessions/${encodeURIComponent(sessionId)}/leave`, {
      method: 'POST',
      keepalive,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
    }).catch(() => {
      // Best-effort exit attendance update
    });
  },
};
