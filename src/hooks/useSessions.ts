import { useCallback, useEffect, useMemo, useState } from 'react';
import { sessionService } from '../services/sessionService';
import type {
  CreateSessionInput,
  MentorshipSession,
  UpdateSessionInput,
} from '../types/session';
import { useAuth } from './useAuth';

export function useSessions() {
  const { user, profile, isSupabaseConfigured } = useAuth();
  const [sessions, setSessions] = useState<MentorshipSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadSessions = useCallback(async () => {
    if (!isSupabaseConfigured || !user) {
      setSessions([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const list = await sessionService.listSessionsForUser(user.id);
      setSessions(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load mentorship sessions.');
    } finally {
      setLoading(false);
    }
  }, [isSupabaseConfigured, user]);

  useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

  const scheduleSession = useCallback(
    async (input: CreateSessionInput) => {
      if (!user || profile?.role !== 'mentor') {
        throw new Error('Only authenticated mentors can schedule mentorship sessions.');
      }
      const created = await sessionService.createSession(input);
      setSessions((prev) =>
        [...prev, created].sort(
          (a, b) =>
            new Date(a.scheduledStart).getTime() - new Date(b.scheduledStart).getTime()
        )
      );
      return created;
    },
    [user, profile?.role]
  );

  const updateSession = useCallback(
    async (sessionId: string, input: UpdateSessionInput) => {
      if (!user || profile?.role !== 'mentor') {
        throw new Error('Only authenticated mentors can update mentorship sessions.');
      }
      const updated = await sessionService.updateSession(sessionId, input);
      setSessions((prev) =>
        prev
          .map((item) => (item.id === sessionId ? updated : item))
          .sort(
            (a, b) =>
              new Date(a.scheduledStart).getTime() - new Date(b.scheduledStart).getTime()
          )
      );
      return updated;
    },
    [user, profile?.role]
  );

  const cancelSession = useCallback(
    async (sessionId: string) => {
      if (!user || profile?.role !== 'mentor') {
        throw new Error('Only authenticated mentors can cancel mentorship sessions.');
      }
      const cancelled = await sessionService.cancelSession(sessionId);
      setSessions((prev) =>
        prev.map((item) => (item.id === sessionId ? cancelled : item))
      );
      return cancelled;
    },
    [user, profile?.role]
  );

  const { upcomingSessions, pastSessions, cancelledSessions, previousSessions } =
    useMemo(() => {
      const nowMs = Date.now();
      const upcoming: MentorshipSession[] = [];
      const past: MentorshipSession[] = [];
      const cancelled: MentorshipSession[] = [];

      for (const session of sessions) {
        const status = session.status.toLowerCase();
        if (status === 'cancelled') {
          cancelled.push(session);
          continue;
        }
        if (status === 'completed') {
          past.push(session);
          continue;
        }
        if (status === 'in_progress') {
          upcoming.push(session);
          continue;
        }
        const endMs = new Date(session.scheduledEnd).getTime();
        if (Number.isNaN(endMs) || endMs >= nowMs) {
          upcoming.push(session);
        } else {
          past.push(session);
        }
      }

      const pastDesc = [...past].reverse();
      const cancelledDesc = [...cancelled].reverse();

      return {
        upcomingSessions: upcoming,
        pastSessions: pastDesc,
        cancelledSessions: cancelledDesc,
        previousSessions: [...pastDesc, ...cancelledDesc],
      };
    }, [sessions]);

  return {
    sessions,
    upcomingSessions,
    pastSessions,
    cancelledSessions,
    previousSessions,
    loading,
    error,
    scheduleSession,
    updateSession,
    cancelSession,
    reload: loadSessions,
  };
}
