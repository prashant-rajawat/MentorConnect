import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  Clock,
  Send,
  UserPlus,
  XCircle,
} from 'lucide-react';
import { Avatar } from '../components/common/Avatar';
import { ConfigurationNotice } from '../components/common/ConfigurationNotice';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Label } from '../components/ui/label';
import { Textarea } from '../components/ui/textarea';
import { useAuth } from '../hooks/useAuth';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { mentorService, MigrationRequiredError } from '../services/mentorService';
import type { MentorshipRequest } from '../types/session';
import type { UserProfile } from '../types/user';

export function MentorProfilePage() {
  const { mentorId } = useParams<{ mentorId: string }>();
  const { profile, session } = useAuth();
  const accessToken = session?.access_token ?? '';
  const roleView = profile?.role === 'mentor' ? 'mentor' : 'student';

  const [mentor, setMentor] = useState<UserProfile | null>(null);
  const [existingRequest, setExistingRequest] = useState<MentorshipRequest | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [migrationNotice, setMigrationNotice] = useState<string | null>(null);

  const [introMessage, setIntroMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  const loadMentor = useCallback(async () => {
    if (!mentorId || !accessToken) return;
    setLoading(true);
    setError(null);
    try {
      const data = await mentorService.getMentorDetails(accessToken, mentorId);
      setMentor(data.mentor);
      setExistingRequest(data.existingRequest);
    } catch (err) {
      if (err instanceof MigrationRequiredError) {
        setMigrationNotice(err.message);
      } else {
        setError(err instanceof Error ? err.message : 'Unable to load mentor profile.');
      }
    } finally {
      setLoading(false);
    }
  }, [mentorId, accessToken]);

  useEffect(() => {
    void loadMentor();
  }, [loadMentor]);

  async function handleRequestSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!mentor || !accessToken) return;
    setSubmitting(true);
    setError(null);

    try {
      const created = await mentorService.sendMentorshipRequest(
        accessToken,
        mentor.id,
        introMessage
      );
      setExistingRequest(created);
      setIntroMessage('');
      setFeedbackMessage(`Mentorship request sent to ${mentor.displayName}.`);
    } catch (err) {
      if (err instanceof MigrationRequiredError) {
        setMigrationNotice(err.message);
      } else {
        setError(err instanceof Error ? err.message : 'Unable to submit mentorship request.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCancelRequest() {
    if (!existingRequest || !accessToken) return;
    setSubmitting(true);
    setError(null);
    try {
      const updated = await mentorService.respondToMentorshipRequest(
        accessToken,
        existingRequest.id,
        'cancelled'
      );
      setExistingRequest(updated);
      setFeedbackMessage('Pending mentorship request cancelled.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to cancel mentorship request.');
    } finally {
      setSubmitting(false);
    }
  }

  const combinedExpertise = mentor
    ? Array.from(new Set([...mentor.expertise, ...mentor.skills]))
    : [];

  return (
    <DashboardLayout
      roleView={roleView}
      breadcrumb="Dashboard / Mentors / Profile"
      headerAction={
        <Link to="/mentors">
          <Button variant="outline" size="sm">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            All Mentors
          </Button>
        </Link>
      }
    >
      <div className="space-y-6">
        {feedbackMessage ? (
          <div
            role="status"
            className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
          >
            <span className="inline-flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
              {feedbackMessage}
            </span>
            <button
              type="button"
              onClick={() => setFeedbackMessage(null)}
              className="text-xs font-medium text-emerald-800 hover:underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        ) : null}

        {migrationNotice ? (
          <ConfigurationNotice
            title="Supabase migration required"
            description={migrationNotice}
          />
        ) : null}

        {loading ? (
          <div className="space-y-4">
            <div className="h-40 rounded-xl border border-slate-200 bg-white animate-pulse" />
            <div className="h-56 rounded-xl border border-slate-200 bg-white animate-pulse" />
          </div>
        ) : error || !mentor ? (
          <ConfigurationNotice
            title="Mentor profile unavailable"
            description={error ?? 'This mentor profile could not be found.'}
          />
        ) : (
          <div className="grid gap-8 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-8">
              <Card>
                <CardContent className="pt-6">
                  <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
                    <Avatar src={mentor.avatarUrl} name={mentor.displayName} size="lg" />
                    <div className="space-y-2 min-w-0 flex-1">
                      <p className="text-xs font-semibold uppercase tracking-wide text-blue-700">
                        Verified Mentor Profile
                      </p>
                      <h1 className="font-display text-2xl font-bold tracking-tight text-[#0F1B38]">
                        {mentor.displayName}
                      </h1>
                      <p className="text-sm font-medium text-slate-700">
                        {mentor.headline || '1-on-1 Software Engineering Mentor'}
                      </p>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 tabular-nums">
                        <span>Timezone: {mentor.timezone}</span>
                        {mentor.yearsExperience !== null ? (
                          <span>{mentor.yearsExperience} years experience</span>
                        ) : null}
                      </div>
                    </div>
                  </div>

                  <div className="mt-6 border-t border-slate-100 pt-5 space-y-5">
                    <div>
                      <h2 className="font-display text-sm font-semibold text-[#0F1B38]">About</h2>
                      <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-slate-600">
                        {mentor.bio || 'No mentor biography provided yet.'}
                      </p>
                    </div>

                    <div>
                      <h2 className="font-display text-sm font-semibold text-[#0F1B38]">
                        Expertise &amp; Technical Skills
                      </h2>
                      {combinedExpertise.length === 0 ? (
                        <p className="mt-1.5 text-sm text-slate-500">
                          No skills listed on this profile yet.
                        </p>
                      ) : (
                        <div className="mt-2 flex flex-wrap gap-2">
                          {combinedExpertise.map((item) => (
                            <span
                              key={item}
                              className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-800"
                            >
                              {item}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="border-t border-slate-100 pt-4">
                      <h2 className="font-display text-sm font-semibold text-[#0F1B38]">
                        Availability
                      </h2>
                      <p className="mt-1.5 flex items-start gap-2 text-sm text-slate-600">
                        <CalendarClock
                          className="mt-0.5 h-4 w-4 shrink-0 text-blue-700"
                          aria-hidden="true"
                        />
                        <span>
                          {mentor.availabilityNotes ||
                            'Availability notes have not been published yet. Send a mentorship request to coordinate times.'}
                        </span>
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>

            <div className="space-y-6 lg:col-span-4">
              <Card>
                <CardHeader className="border-b border-slate-100">
                  <CardTitle>Mentorship Connection</CardTitle>
                  <CardDescription>
                    Connect with {mentor.displayName} for 1-on-1 coaching sessions.
                  </CardDescription>
                </CardHeader>
                <CardContent className="pt-6">
                  {roleView !== 'student' ? (
                    <p className="text-sm text-slate-600">
                      Signed in as a mentor. Switch to a student account to send mentorship
                      requests, or edit your own profile in{' '}
                      <Link to="/settings" className="font-medium text-blue-700 hover:underline">
                        Profile &amp; Settings
                      </Link>
                      .
                    </p>
                  ) : existingRequest?.status === 'accepted' ? (
                    <div className="space-y-3">
                      <div className="flex items-center gap-2 text-sm font-semibold text-emerald-700">
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        <span>Connected Mentor</span>
                      </div>
                      <p className="text-sm text-slate-600">
                        Your mentorship connection is active. Upcoming sessions scheduled with{' '}
                        {mentor.displayName} appear on your Student Dashboard.
                      </p>
                      <Link to="/student">
                        <Button variant="outline" size="sm" className="w-full">
                          Go to Student Dashboard
                        </Button>
                      </Link>
                    </div>
                  ) : existingRequest?.status === 'pending' ? (
                    <div className="space-y-4">
                      <div className="flex items-center gap-2 text-sm font-semibold text-amber-800">
                        <Clock className="h-4 w-4" aria-hidden="true" />
                        <span>Request Pending Review</span>
                      </div>
                      {existingRequest.message ? (
                        <p className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
                          “{existingRequest.message}”
                        </p>
                      ) : null}
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={submitting}
                        onClick={() => void handleCancelRequest()}
                        className="w-full border-red-200 text-red-700 hover:bg-red-50"
                      >
                        <XCircle className="h-4 w-4" aria-hidden="true" />
                        {submitting ? 'Cancelling...' : 'Cancel Pending Request'}
                      </Button>
                    </div>
                  ) : (
                    <form onSubmit={(e) => void handleRequestSubmit(e)} className="space-y-4">
                      {existingRequest?.status === 'rejected' ? (
                        <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
                          Your earlier request was declined. You can send an updated introduction if
                          your goals have changed.
                        </p>
                      ) : null}

                      <div className="space-y-1.5">
                        <Label htmlFor="profile-request-message">Introduce your goals</Label>
                        <Textarea
                          id="profile-request-message"
                          rows={4}
                          maxLength={1000}
                          placeholder="Share your background, topics you want to work on, and timezone..."
                          value={introMessage}
                          onChange={(e) => setIntroMessage(e.target.value)}
                        />
                      </div>

                      <Button
                        type="submit"
                        variant="primary"
                        disabled={submitting}
                        className="w-full"
                      >
                        {submitting ? (
                          'Sending Request...'
                        ) : (
                          <>
                            <UserPlus className="h-4 w-4" aria-hidden="true" />
                            <span>Send Mentorship Request</span>
                            <Send className="h-3.5 w-3.5" aria-hidden="true" />
                          </>
                        )}
                      </Button>
                    </form>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
