import { Router } from 'express';
import {
  authenticateUserClient,
  isMissingRelationOrColumnError,
  UUID_PATTERN,
} from '../lib/supabaseHelpers';

export const notificationsRouter = Router();

function mapNotificationRow(row: {
  id: string;
  user_id: string;
  type: string;
  title: string;
  body: string;
  link: string | null;
  metadata: unknown;
  is_read: boolean;
  created_at: string;
}) {
  return {
    id: row.id,
    userId: row.user_id,
    type: row.type,
    title: row.title,
    body: row.body,
    link: row.link,
    metadata: row.metadata ?? {},
    isRead: row.is_read,
    createdAt: row.created_at,
  };
}

notificationsRouter.get('/', async (req, res) => {
  const auth = await authenticateUserClient(req, res);
  if (!auth) return;

  const { data: rows, error } = await auth.client
    .from('notifications')
    .select('id, user_id, type, title, body, link, metadata, is_read, created_at')
    .eq('user_id', auth.userId)
    .order('created_at', { ascending: false })
    .limit(60);

  if (error) {
    if (isMissingRelationOrColumnError(error)) {
      res.json({
        notifications: [],
        unreadCount: 0,
        migrationRequired: true,
      });
      return;
    }
    res.status(500).json({ error: error.message });
    return;
  }

  const currentRows = rows ?? [];

  // Synthesize in-app upcoming session reminders (sessions starting within the next 24h)
  const nowMs = Date.now();
  const next24hIso = new Date(nowMs + 24 * 60 * 60 * 1000).toISOString();
  const nowIso = new Date(nowMs).toISOString();

  const { data: upcomingSessions } = await auth.client
    .from('mentorship_sessions')
    .select('id, title, scheduled_start, status')
    .or(`mentor_id.eq.${auth.userId},student_id.eq.${auth.userId}`)
    .gte('scheduled_start', nowIso)
    .lte('scheduled_start', next24hIso);

  const existingReminderSessionIds = new Set(
    currentRows
      .filter((n) => n.type === 'session_reminder')
      .map((n) => {
        const meta =
          n.metadata && typeof n.metadata === 'object' && !Array.isArray(n.metadata)
            ? (n.metadata as Record<string, unknown>)
            : null;
        return typeof meta?.sessionId === 'string' ? meta.sessionId : '';
      })
      .filter(Boolean)
  );

  const insertedReminders: typeof currentRows = [];
  for (const session of upcomingSessions ?? []) {
    const normalized = session.status.toLowerCase();
    if (normalized === 'cancelled' || normalized === 'completed') continue;
    if (existingReminderSessionIds.has(session.id)) continue;

    const { data: createdReminder } = await auth.client
      .from('notifications')
      .insert({
        user_id: auth.userId,
        type: 'session_reminder',
        title: `Upcoming session: ${session.title}`,
        body: `Scheduled to start at ${new Date(session.scheduled_start).toLocaleString()}.`,
        link: `/sessions/${session.id}`,
        metadata: { sessionId: session.id },
      })
      .select('id, user_id, type, title, body, link, metadata, is_read, created_at')
      .maybeSingle();

    if (createdReminder) {
      insertedReminders.push(createdReminder);
      existingReminderSessionIds.add(session.id);
    }
  }

  const combined = [...insertedReminders, ...currentRows]
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, 60)
    .map(mapNotificationRow);

  res.json({
    notifications: combined,
    unreadCount: combined.filter((n) => !n.isRead).length,
    migrationRequired: false,
  });
});

notificationsRouter.patch('/:notificationId/read', async (req, res) => {
  const auth = await authenticateUserClient(req, res);
  if (!auth) return;

  const { notificationId } = req.params;
  if (!notificationId || !UUID_PATTERN.test(notificationId)) {
    res.status(400).json({ error: 'Invalid notification ID.' });
    return;
  }

  const { data, error } = await auth.client
    .from('notifications')
    .update({ is_read: true })
    .eq('id', notificationId)
    .eq('user_id', auth.userId)
    .select('id, user_id, type, title, body, link, metadata, is_read, created_at')
    .maybeSingle();

  if (error) {
    if (isMissingRelationOrColumnError(error)) {
      res.status(503).json({
        code: 'MIGRATION_REQUIRED',
        error: 'Notifications table requires applying the Supabase migration.',
      });
      return;
    }
    res.status(400).json({ error: error.message });
    return;
  }

  if (!data) {
    res.status(404).json({ error: 'Notification not found.' });
    return;
  }

  res.json({ notification: mapNotificationRow(data) });
});

notificationsRouter.post('/read-all', async (req, res) => {
  const auth = await authenticateUserClient(req, res);
  if (!auth) return;

  const { error } = await auth.client
    .from('notifications')
    .update({ is_read: true })
    .eq('user_id', auth.userId)
    .eq('is_read', false);

  if (error) {
    if (isMissingRelationOrColumnError(error)) {
      res.json({ ok: true });
      return;
    }
    res.status(400).json({ error: error.message });
    return;
  }

  res.json({ ok: true });
});
