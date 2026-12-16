import { Router } from 'express';
import type { UserRole } from '../../../src/types/user';
import { loadWebRtcIceConfig } from '../config/env';
import {
  authenticateUserClient,
  dispatchNotification,
  emitRealtimeSessionEvent,
  isMissingRelationOrColumnError,
  UUID_PATTERN,
} from '../lib/supabaseHelpers';

export const sessionsRouter = Router();

sessionsRouter.get('/', async (req, res) => {
  const auth = await authenticateUserClient(req, res);
  if (!auth) return;

  const { data, error } = await auth.client
    .from('mentorship_sessions')
    .select(
      'id, mentor_id, student_id, title, description, scheduled_start, scheduled_end, status, created_at, updated_at'
    )
    .or(`mentor_id.eq.${auth.userId},student_id.eq.${auth.userId}`)
    .order('scheduled_start', { ascending: true });

  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }

  res.json({ sessions: data ?? [] });
});

// Must be registered before /:sessionId so "feedback" isn't treated as a UUID param
sessionsRouter.get('/feedback/received', async (req, res) => {
  const auth = await authenticateUserClient(req, res);
  if (!auth) return;

  const { data: rows, error } = await auth.client
    .from('session_feedback')
    .select('id, session_id, reviewer_id, reviewee_id, rating, comment, created_at')
    .eq('reviewee_id', auth.userId)
    .order('created_at', { ascending: false });

  if (error) {
    if (isMissingRelationOrColumnError(error)) {
      res.json({
        feedback: [],
        averageRating: null,
        totalCount: 0,
        migrationRequired: true,
      });
      return;
    }
    res.status(500).json({ error: error.message });
    return;
  }

  const list = rows ?? [];
  const reviewerIds = Array.from(new Set(list.map((f) => f.reviewer_id)));
  const sessionIds = Array.from(new Set(list.map((f) => f.session_id)));

  const reviewerMap = new Map<string, { displayName: string; avatarUrl: string | null; role: UserRole }>();
  if (reviewerIds.length > 0) {
    const { data: profiles } = await auth.client
      .from('profiles')
      .select('id, display_name, avatar_url, role')
      .in('id', reviewerIds);
    for (const p of profiles ?? []) {
      reviewerMap.set(p.id, {
        displayName: p.display_name || 'Participant',
        avatarUrl: p.avatar_url ?? null,
        role: p.role,
      });
    }
  }

  const sessionMap = new Map<string, string>();
  if (sessionIds.length > 0) {
    const { data: sessions } = await auth.client
      .from('mentorship_sessions')
      .select('id, title')
      .in('id', sessionIds);
    for (const s of sessions ?? []) {
      sessionMap.set(s.id, s.title);
    }
  }

  const totalCount = list.length;
  const averageRating =
    totalCount > 0
      ? Number((list.reduce((sum, item) => sum + item.rating, 0) / totalCount).toFixed(2))
      : null;

  res.json({
    feedback: list.map((item) => {
      const reviewer = reviewerMap.get(item.reviewer_id);
      return {
        id: item.id,
        sessionId: item.session_id,
        reviewerId: item.reviewer_id,
        revieweeId: item.reviewee_id,
        rating: item.rating,
        comment: item.comment,
        createdAt: item.created_at,
        sessionTitle: sessionMap.get(item.session_id) ?? 'Mentorship Session',
        reviewer: reviewer
          ? {
              id: item.reviewer_id,
              displayName: reviewer.displayName,
              avatarUrl: reviewer.avatarUrl,
              role: reviewer.role,
            }
          : null,
      };
    }),
    averageRating,
    totalCount,
    migrationRequired: false,
  });
});

sessionsRouter.get('/:sessionId', async (req, res) => {
  const auth = await authenticateUserClient(req, res);
  if (!auth) return;

  const { sessionId } = req.params;
  if (!sessionId || !UUID_PATTERN.test(sessionId)) {
    res.status(400).json({ error: 'Invalid mentorship session ID.' });
    return;
  }

  const { data, error } = await auth.client
    .from('mentorship_sessions')
    .select(
      'id, mentor_id, student_id, title, description, scheduled_start, scheduled_end, status, created_at, updated_at'
    )
    .eq('id', sessionId)
    .maybeSingle();

  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }

  if (!data || (data.mentor_id !== auth.userId && data.student_id !== auth.userId)) {
    res.status(403).json({
      error: 'Session not found or you are not an assigned participant.',
    });
    return;
  }

  res.json({ session: data });
});

sessionsRouter.post('/:sessionId/join', async (req, res) => {
  const auth = await authenticateUserClient(req, res);
  if (!auth) return;

  const { sessionId } = req.params;
  if (!sessionId || !UUID_PATTERN.test(sessionId)) {
    res.status(400).json({ error: 'Invalid mentorship session ID.' });
    return;
  }

  const { data: sessionRow, error: sessionError } = await auth.client
    .from('mentorship_sessions')
    .select('id, mentor_id, student_id, status, scheduled_start, scheduled_end')
    .eq('id', sessionId)
    .maybeSingle();

  if (sessionError) {
    res.status(500).json({ error: sessionError.message });
    return;
  }

  if (!sessionRow || (sessionRow.mentor_id !== auth.userId && sessionRow.student_id !== auth.userId)) {
    res.status(403).json({
      allowed: false,
      canJoinActive: false,
      readOnly: false,
      error: 'Only the assigned mentor and student can access this mentorship session.',
    });
    return;
  }

  const participantRole: UserRole =
    sessionRow.mentor_id === auth.userId ? 'mentor' : 'student';
  const normalizedStatus = sessionRow.status.toLowerCase();

  if (normalizedStatus === 'cancelled') {
    res.status(403).json({
      allowed: false,
      canJoinActive: false,
      readOnly: false,
      participantRole,
      status: sessionRow.status,
      error: 'This mentorship session has been cancelled and cannot be joined.',
    });
    return;
  }

  const endMs = new Date(sessionRow.scheduled_end).getTime();
  const isExpired =
    normalizedStatus !== 'in_progress' && !Number.isNaN(endMs) && endMs < Date.now();

  if (normalizedStatus === 'completed' || isExpired) {
    res.json({
      allowed: true,
      canJoinActive: false,
      readOnly: true,
      participantRole,
      status: sessionRow.status,
      reason:
        normalizedStatus === 'completed'
          ? 'This session is marked completed. Workspace is open in read-only mode.'
          : 'The scheduled session window has ended. Workspace is open in read-only mode.',
    });
    return;
  }

  // Record participant attendance in session_participants using authenticated user's RLS client
  const now = new Date().toISOString();
  const { data: existingParticipant, error: lookupError } = await auth.client
    .from('session_participants')
    .select('id')
    .eq('session_id', sessionId)
    .eq('user_id', auth.userId)
    .maybeSingle();

  if (!lookupError) {
    if (existingParticipant) {
      await auth.client
        .from('session_participants')
        .update({ joined_at: now, left_at: null })
        .eq('id', existingParticipant.id);
    } else {
      await auth.client.from('session_participants').insert({
        session_id: sessionId,
        user_id: auth.userId,
        participant_role: participantRole,
        joined_at: now,
      });
    }
  }

  // Automatically transition upcoming/scheduled sessions into in_progress when joined inside window
  let effectiveStatus = sessionRow.status;
  const startMs = new Date(sessionRow.scheduled_start).getTime();
  if (
    (normalizedStatus === 'upcoming' || normalizedStatus === 'scheduled') &&
    !Number.isNaN(startMs) &&
    Date.now() >= startMs - 15 * 60 * 1000
  ) {
    const { data: started } = await auth.client
      .from('mentorship_sessions')
      .update({ status: 'in_progress', updated_at: now })
      .eq('id', sessionId)
      .select('status')
      .maybeSingle();
    if (started?.status) {
      effectiveStatus = started.status;
    }
  }

  res.json({
    allowed: true,
    canJoinActive: true,
    readOnly: false,
    participantRole,
    status: effectiveStatus,
  });
});

sessionsRouter.post('/:sessionId/leave', async (req, res) => {
  const auth = await authenticateUserClient(req, res);
  if (!auth) return;

  const { sessionId } = req.params;
  if (!sessionId || !UUID_PATTERN.test(sessionId)) {
    res.status(400).json({ error: 'Invalid mentorship session ID.' });
    return;
  }

  const { data: sessionRow } = await auth.client
    .from('mentorship_sessions')
    .select('id, mentor_id, student_id')
    .eq('id', sessionId)
    .maybeSingle();

  if (!sessionRow || (sessionRow.mentor_id !== auth.userId && sessionRow.student_id !== auth.userId)) {
    res.status(403).json({ error: 'Unauthorized session access.' });
    return;
  }

  const { error } = await auth.client
    .from('session_participants')
    .update({ left_at: new Date().toISOString() })
    .eq('session_id', sessionId)
    .eq('user_id', auth.userId);

  if (error) {
    res.status(400).json({ error: error.message });
    return;
  }

  res.json({ ok: true });
});

sessionsRouter.post('/:sessionId/end', async (req, res) => {
  const auth = await authenticateUserClient(req, res);
  if (!auth) return;

  const { sessionId } = req.params;
  if (!sessionId || !UUID_PATTERN.test(sessionId)) {
    res.status(400).json({ error: 'Invalid mentorship session ID.' });
    return;
  }

  const { data: sessionRow, error: sessionError } = await auth.client
    .from('mentorship_sessions')
    .select('id, mentor_id, student_id, title, status')
    .eq('id', sessionId)
    .maybeSingle();

  if (sessionError || !sessionRow) {
    res.status(404).json({ error: 'Mentorship session not found.' });
    return;
  }

  if (sessionRow.mentor_id !== auth.userId) {
    res.status(403).json({
      error: 'Only the assigned mentor can end and complete this mentorship session.',
    });
    return;
  }

  const normalized = sessionRow.status.toLowerCase();
  if (normalized === 'cancelled') {
    res.status(400).json({ error: 'Cancelled sessions cannot be marked completed.' });
    return;
  }

  if (normalized === 'completed') {
    res.json({ ok: true, status: 'completed', alreadyCompleted: true });
    return;
  }

  const now = new Date().toISOString();
  let updateError = null as { message: string } | null;

  const extRes = await auth.client
    .from('mentorship_sessions')
    .update({
      status: 'completed',
      completed_at: now,
      ended_by: auth.userId,
      updated_at: now,
    })
    .eq('id', sessionId)
    .eq('mentor_id', auth.userId);

  if (extRes.error && isMissingRelationOrColumnError(extRes.error)) {
    const coreRes = await auth.client
      .from('mentorship_sessions')
      .update({
        status: 'completed',
        updated_at: now,
      })
      .eq('id', sessionId)
      .eq('mentor_id', auth.userId);
    updateError = coreRes.error;
  } else {
    updateError = extRes.error;
  }

  if (updateError) {
    res.status(400).json({ error: updateError.message });
    return;
  }

  await auth.client
    .from('session_participants')
    .update({ left_at: now })
    .eq('session_id', sessionId)
    .is('left_at', null);

  emitRealtimeSessionEvent(sessionId, 'session:ended', {
    sessionId,
    endedBy: auth.userId,
    completedAt: now,
  });

  void dispatchNotification({
    client: auth.client,
    recipientId: sessionRow.student_id,
    type: 'session_completed',
    title: `Session completed: ${sessionRow.title}`,
    body: `${auth.displayName} ended the session. You can now submit session feedback.`,
    link: `/sessions/${sessionId}`,
    metadata: { sessionId },
  });

  res.json({
    ok: true,
    status: 'completed',
    completedAt: now,
  });
});

sessionsRouter.post('/:sessionId/notify', async (req, res) => {
  const auth = await authenticateUserClient(req, res);
  if (!auth) return;

  const { sessionId } = req.params;
  if (!sessionId || !UUID_PATTERN.test(sessionId)) {
    res.status(400).json({ error: 'Invalid mentorship session ID.' });
    return;
  }

  const eventType = req.body?.eventType;
  if (
    eventType !== 'session_scheduled' &&
    eventType !== 'session_rescheduled' &&
    eventType !== 'session_cancelled'
  ) {
    res.status(400).json({ error: 'Unsupported session notification type.' });
    return;
  }

  const { data: sessionRow } = await auth.client
    .from('mentorship_sessions')
    .select('id, mentor_id, student_id, title, scheduled_start')
    .eq('id', sessionId)
    .maybeSingle();

  if (!sessionRow || (sessionRow.mentor_id !== auth.userId && sessionRow.student_id !== auth.userId)) {
    res.status(403).json({ error: 'Unauthorized session notification request.' });
    return;
  }

  const recipientId =
    sessionRow.mentor_id === auth.userId ? sessionRow.student_id : sessionRow.mentor_id;

  const titles: Record<string, string> = {
    session_scheduled: `New session scheduled: ${sessionRow.title}`,
    session_rescheduled: `Session rescheduled: ${sessionRow.title}`,
    session_cancelled: `Session cancelled: ${sessionRow.title}`,
  };

  const formattedStart = new Date(sessionRow.scheduled_start).toLocaleString();
  const bodies: Record<string, string> = {
    session_scheduled: `${auth.displayName} scheduled a 1-on-1 session for ${formattedStart}.`,
    session_rescheduled: `${auth.displayName} updated the session time to ${formattedStart}.`,
    session_cancelled: `${auth.displayName} cancelled the session originally scheduled for ${formattedStart}.`,
  };

  await dispatchNotification({
    client: auth.client,
    recipientId,
    type: eventType,
    title: titles[eventType],
    body: bodies[eventType],
    link: `/sessions/${sessionId}`,
    metadata: { sessionId },
  });

  res.json({ ok: true });
});

sessionsRouter.get('/:sessionId/feedback', async (req, res) => {
  const auth = await authenticateUserClient(req, res);
  if (!auth) return;

  const { sessionId } = req.params;
  if (!sessionId || !UUID_PATTERN.test(sessionId)) {
    res.status(400).json({ error: 'Invalid mentorship session ID.' });
    return;
  }

  const { data: sessionRow } = await auth.client
    .from('mentorship_sessions')
    .select('id, mentor_id, student_id')
    .eq('id', sessionId)
    .maybeSingle();

  if (!sessionRow || (sessionRow.mentor_id !== auth.userId && sessionRow.student_id !== auth.userId)) {
    res.status(403).json({ error: 'Only session participants can view session feedback.' });
    return;
  }

  const { data, error } = await auth.client
    .from('session_feedback')
    .select('id, session_id, reviewer_id, reviewee_id, rating, comment, created_at')
    .eq('session_id', sessionId)
    .order('created_at', { ascending: false });

  if (error) {
    if (isMissingRelationOrColumnError(error)) {
      res.json({ feedback: [], migrationRequired: true });
      return;
    }
    res.status(500).json({ error: error.message });
    return;
  }

  res.json({
    feedback: (data ?? []).map((item) => ({
      id: item.id,
      sessionId: item.session_id,
      reviewerId: item.reviewer_id,
      revieweeId: item.reviewee_id,
      rating: item.rating,
      comment: item.comment,
      createdAt: item.created_at,
    })),
    migrationRequired: false,
  });
});

sessionsRouter.post('/:sessionId/feedback', async (req, res) => {
  const auth = await authenticateUserClient(req, res);
  if (!auth) return;

  const { sessionId } = req.params;
  if (!sessionId || !UUID_PATTERN.test(sessionId)) {
    res.status(400).json({ error: 'Invalid mentorship session ID.' });
    return;
  }

  const rating = Number(req.body?.rating);
  const comment = typeof req.body?.comment === 'string' ? req.body.comment.trim() : '';

  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    res.status(400).json({ error: 'Rating must be a whole number from 1 to 5.' });
    return;
  }

  if (comment.length > 1500) {
    res.status(400).json({ error: 'Feedback comment must be 1500 characters or fewer.' });
    return;
  }

  const { data: sessionRow, error: sessionError } = await auth.client
    .from('mentorship_sessions')
    .select('id, mentor_id, student_id, title, status')
    .eq('id', sessionId)
    .maybeSingle();

  if (
    sessionError ||
    !sessionRow ||
    (sessionRow.mentor_id !== auth.userId && sessionRow.student_id !== auth.userId)
  ) {
    res.status(403).json({ error: 'Only assigned session participants can submit feedback.' });
    return;
  }

  if (sessionRow.status.toLowerCase() !== 'completed') {
    res.status(400).json({ error: 'Feedback can only be submitted after a session is completed.' });
    return;
  }

  const revieweeId =
    sessionRow.mentor_id === auth.userId ? sessionRow.student_id : sessionRow.mentor_id;

  const { data: created, error: insertError } = await auth.client
    .from('session_feedback')
    .insert({
      session_id: sessionId,
      reviewer_id: auth.userId,
      reviewee_id: revieweeId,
      rating,
      comment,
    })
    .select('id, session_id, reviewer_id, reviewee_id, rating, comment, created_at')
    .single();

  if (insertError) {
    if (isMissingRelationOrColumnError(insertError)) {
      res.status(503).json({
        code: 'MIGRATION_REQUIRED',
        migrationFile: 'backend/supabase/migrations/20261215_mentorconnect_complete.sql',
        error: 'Session feedback requires running the Supabase migration script.',
      });
      return;
    }
    res.status(400).json({ error: insertError.message });
    return;
  }

  void dispatchNotification({
    client: auth.client,
    recipientId: revieweeId,
    type: 'feedback_received',
    title: `New ${rating}/5 feedback on "${sessionRow.title}"`,
    body: comment
      ? comment.slice(0, 120)
      : `${auth.displayName} left feedback for your completed mentorship session.`,
    link: `/sessions/${sessionId}`,
    metadata: { sessionId, feedbackId: created.id, rating },
  });

  res.status(201).json({
    feedback: {
      id: created.id,
      sessionId: created.session_id,
      reviewerId: created.reviewer_id,
      revieweeId: created.reviewee_id,
      rating: created.rating,
      comment: created.comment,
      createdAt: created.created_at,
    },
  });
});

sessionsRouter.get('/:sessionId/rtc-config', async (req, res) => {
  const auth = await authenticateUserClient(req, res);
  if (!auth) return;

  const { sessionId } = req.params;
  if (!sessionId || !UUID_PATTERN.test(sessionId)) {
    res.status(400).json({ error: 'Invalid mentorship session ID.' });
    return;
  }

  const { data: sessionRow, error: sessionError } = await auth.client
    .from('mentorship_sessions')
    .select('id, mentor_id, student_id, status, scheduled_end')
    .eq('id', sessionId)
    .maybeSingle();

  if (sessionError) {
    res.status(500).json({ error: sessionError.message });
    return;
  }

  if (!sessionRow || (sessionRow.mentor_id !== auth.userId && sessionRow.student_id !== auth.userId)) {
    res.status(403).json({
      error: 'Only the assigned mentor and student can access call configuration for this session.',
    });
    return;
  }

  const normalizedStatus = sessionRow.status.toLowerCase();
  if (normalizedStatus === 'cancelled' || normalizedStatus === 'completed') {
    res.status(403).json({
      error: `Video calls are disabled because this session is ${normalizedStatus}.`,
    });
    return;
  }

  const endMs = new Date(sessionRow.scheduled_end).getTime();
  if (normalizedStatus !== 'in_progress' && !Number.isNaN(endMs) && endMs < Date.now()) {
    res.status(403).json({
      error: 'Video calls are disabled because the scheduled session window has ended.',
    });
    return;
  }

  res.json(loadWebRtcIceConfig());
});
