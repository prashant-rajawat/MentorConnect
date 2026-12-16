import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, Star } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { formatSessionDate } from '../../lib/utils';
import { sessionService } from '../../services/sessionService';
import type { MentorshipSession, SessionFeedback } from '../../types/session';
import { ConfigurationNotice } from '../common/ConfigurationNotice';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import { Label } from '../ui/label';
import { Textarea } from '../ui/textarea';

interface SessionFeedbackSectionProps {
  session: MentorshipSession;
}

export function SessionFeedbackSection({ session }: SessionFeedbackSectionProps) {
  const { user, session: authSession } = useAuth();
  const accessToken = authSession?.access_token ?? '';

  const [entries, setEntries] = useState<SessionFeedback[]>([]);
  const [loading, setLoading] = useState(true);
  const [migrationRequired, setMigrationRequired] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [rating, setRating] = useState<number>(5);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedNotice, setSubmittedNotice] = useState<string | null>(null);

  const loadFeedback = useCallback(async () => {
    if (!accessToken) return;
    setLoading(true);
    setError(null);
    try {
      const result = await sessionService.getSessionFeedback(session.id, accessToken);
      setEntries(result.feedback);
      setMigrationRequired(result.migrationRequired);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load session feedback.');
    } finally {
      setLoading(false);
    }
  }, [session.id, accessToken]);

  useEffect(() => {
    void loadFeedback();
  }, [loadFeedback]);

  const ownFeedback = entries.find((item) => item.reviewerId === user?.id);
  const counterpartName =
    user?.id === session.mentorId
      ? session.student?.displayName || 'the student'
      : session.mentor?.displayName || 'your mentor';

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!accessToken) return;
    setSubmitting(true);
    setError(null);
    try {
      const created = await sessionService.submitSessionFeedback(
        session.id,
        accessToken,
        rating,
        comment
      );
      setEntries((prev) => [created, ...prev]);
      setComment('');
      setSubmittedNotice('Thank you! Your session rating and feedback have been saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit feedback.');
    } finally {
      setSubmitting(false);
    }
  }

  if (session.status.toLowerCase() !== 'completed') {
    return null;
  }

  return (
    <Card>
      <CardHeader className="border-b border-slate-100">
        <CardTitle>Post-Session Rating &amp; Feedback</CardTitle>
        <CardDescription>
          Share constructive feedback for {counterpartName} and review submitted ratings.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-6 pt-6">
        {migrationRequired ? (
          <ConfigurationNotice
            title="Database migration required for session feedback"
            description="Apply backend/supabase/migrations/20261215_mentorconnect_complete.sql in Supabase SQL Editor to store and view post-session ratings."
          />
        ) : null}

        {submittedNotice ? (
          <div
            role="status"
            className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
            <span>{submittedNotice}</span>
          </div>
        ) : null}

        {error ? (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800"
          >
            {error}
          </div>
        ) : null}

        {loading ? (
          <div className="h-24 rounded-lg bg-slate-100 animate-pulse" />
        ) : (
          <>
            {!ownFeedback && !migrationRequired ? (
              <form
                onSubmit={(e) => void handleSubmit(e)}
                className="space-y-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4"
              >
                <div className="space-y-2">
                  <Label>Your rating (1 to 5 stars)</Label>
                  <div className="flex items-center gap-1.5" role="radiogroup" aria-label="Session rating">
                    {[1, 2, 3, 4, 5].map((value) => {
                      const active = value <= rating;
                      return (
                        <button
                          key={value}
                          type="button"
                          onClick={() => setRating(value)}
                          aria-label={`Rate ${value} out of 5 stars`}
                          aria-checked={rating === value}
                          role="radio"
                          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white transition-colors hover:border-amber-300 cursor-pointer"
                        >
                          <Star
                            className={`h-4 w-4 ${
                              active ? 'fill-amber-400 text-amber-500' : 'text-slate-300'
                            }`}
                          />
                        </button>
                      );
                    })}
                    <span className="ml-2 text-xs font-medium text-slate-600 tabular-nums">
                      {rating} / 5
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="session-feedback-comment">Session feedback</Label>
                  <Textarea
                    id="session-feedback-comment"
                    rows={3}
                    maxLength={1500}
                    placeholder="What went well during this mentorship session? Any takeaways or follow-ups?"
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                  />
                </div>

                <Button type="submit" variant="primary" size="sm" disabled={submitting}>
                  {submitting ? 'Submitting...' : 'Submit Feedback'}
                </Button>
              </form>
            ) : null}

            {entries.length === 0 ? (
              <p className="text-sm text-slate-500">
                No feedback has been submitted for this session yet.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {entries.map((entry) => {
                  const isMine = entry.reviewerId === user?.id;
                  const authorLabel = isMine
                    ? 'Your feedback'
                    : entry.reviewerId === session.mentorId
                      ? session.mentor?.displayName || 'Mentor'
                      : session.student?.displayName || 'Student';

                  return (
                    <div key={entry.id} className="py-3.5 first:pt-0 last:pb-0 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-[#0F1B38]">{authorLabel}</span>
                        <div className="flex items-center gap-2 text-xs text-slate-500 tabular-nums">
                          <span className="inline-flex items-center gap-0.5 font-semibold text-amber-600">
                            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" aria-hidden="true" />
                            {entry.rating}/5
                          </span>
                          <span>·</span>
                          <span>{formatSessionDate(entry.createdAt)}</span>
                        </div>
                      </div>
                      <p className="text-sm leading-relaxed text-slate-600">
                        {entry.comment || 'No written comment added.'}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
