import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Star } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { formatSessionDate } from '../../lib/utils';
import { sessionService } from '../../services/sessionService';
import type { SessionFeedback } from '../../types/session';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';

export function MentorFeedbackPanel() {
  const { session } = useAuth();
  const accessToken = session?.access_token ?? '';

  const [feedback, setFeedback] = useState<SessionFeedback[]>([]);
  const [averageRating, setAverageRating] = useState<number | null>(null);
  const [totalCount, setTotalCount] = useState(0);
  const [migrationRequired, setMigrationRequired] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadFeedback = useCallback(async () => {
    if (!accessToken) return;
    setLoading(true);
    setError(null);
    try {
      const result = await sessionService.listReceivedFeedback(accessToken);
      setFeedback(result.feedback);
      setAverageRating(result.averageRating);
      setTotalCount(result.totalCount);
      setMigrationRequired(result.migrationRequired);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load feedback.');
    } finally {
      setLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    void loadFeedback();
  }, [loadFeedback]);

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-4 border-b border-slate-100">
        <div>
          <CardTitle>Student Feedback</CardTitle>
          <CardDescription>Verified ratings and notes from completed sessions.</CardDescription>
        </div>

        {averageRating !== null ? (
          <div className="text-right tabular-nums shrink-0">
            <p className="inline-flex items-center gap-1 font-display text-lg font-bold text-[#0F1B38]">
              <Star className="h-4 w-4 fill-amber-400 text-amber-500" aria-hidden="true" />
              {averageRating.toFixed(1)}
            </p>
            <p className="text-xs text-slate-500">
              {totalCount} {totalCount === 1 ? 'review' : 'reviews'}
            </p>
          </div>
        ) : null}
      </CardHeader>

      <CardContent className="pt-5">
        {loading ? (
          <div className="h-20 rounded-lg bg-slate-100 animate-pulse" />
        ) : migrationRequired ? (
          <p className="text-xs text-slate-500">
            Apply the SQL migration in{' '}
            <code className="font-mono text-slate-700">
              backend/supabase/migrations/20261215_mentorconnect_complete.sql
            </code>{' '}
            to collect and display session feedback.
          </p>
        ) : error ? (
          <p className="text-xs text-red-700">{error}</p>
        ) : feedback.length === 0 ? (
          <p className="text-sm text-slate-500">
            No student feedback submitted yet. Completed sessions allow students to leave ratings
            and takeaways.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {feedback.slice(0, 5).map((item) => (
              <div key={item.id} className="py-3 first:pt-0 last:pb-0 space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <Link
                    to={`/sessions/${item.sessionId}`}
                    className="font-semibold text-[#0F1B38] hover:text-blue-700 hover:underline truncate"
                  >
                    {item.sessionTitle || 'Mentorship Session'}
                  </Link>
                  <span className="inline-flex items-center gap-1 font-semibold text-amber-600 tabular-nums shrink-0">
                    <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" aria-hidden="true" />
                    {item.rating}/5
                  </span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {item.comment || 'No written comment.'}
                </p>
                <p className="text-[11px] text-slate-400 tabular-nums">
                  {item.reviewer?.displayName || 'Student'} · {formatSessionDate(item.createdAt)}
                </p>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
