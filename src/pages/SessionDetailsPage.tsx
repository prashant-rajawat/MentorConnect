import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowUpRight,
  CalendarClock,
  Check,
  CheckCircle2,
  Copy,
  Link2,
  SquareCheck,
  XCircle,
} from 'lucide-react';
import { Avatar } from '../components/common/Avatar';
import { ConfigurationNotice } from '../components/common/ConfigurationNotice';
import { CancelSessionDialog } from '../components/dashboard/CancelSessionDialog';
import { ScheduleSessionModal } from '../components/dashboard/ScheduleSessionModal';
import { SessionFeedbackSection } from '../components/dashboard/SessionFeedbackSection';
import { SessionCountdown } from '../components/workspace/SessionCountdown';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Dialog } from '../components/ui/dialog';
import { useAuth } from '../hooks/useAuth';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { formatSessionDate, formatSessionTime, getSessionDurationMinutes } from '../lib/utils';
import { sessionService } from '../services/sessionService';
import { workspaceService } from '../services/workspaceService';
import type { MentorshipSession, SessionParticipant, UpdateSessionInput } from '../types/session';

function getStatusLabelClass(status: string): string {
  const normalized = status.toLowerCase();
  if (normalized === 'cancelled') return 'text-red-700';
  if (normalized === 'completed') return 'text-slate-600';
  if (normalized === 'in_progress') return 'text-emerald-700';
  return 'text-blue-700';
}

export function SessionDetailsPage() {
  const { sessionId } = useParams<{ sessionId?: string }>();
  const { user, profile, session: authSession } = useAuth();

  const [session, setSession] = useState<MentorshipSession | null>(null);
  const [participants, setParticipants] = useState<SessionParticipant[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [endConfirmOpen, setEndConfirmOpen] = useState(false);
  const [endingSession, setEndingSession] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const dashboardPath = profile?.role === 'mentor' ? '/mentor' : '/student';
  const roleView = profile?.role === 'mentor' ? 'mentor' : 'student';
  const accessToken = authSession?.access_token ?? '';

  const loadDetails = useCallback(async () => {
    if (!sessionId || !user) return;
    setLoading(true);
    setError(null);
    try {
      const record = await sessionService.getSessionById(sessionId);
      if (!record || (record.mentorId !== user.id && record.studentId !== user.id)) {
        setSession(null);
        setParticipants([]);
        return;
      }
      setSession(record);
      const attendance = await workspaceService.listParticipants(record.id);
      setParticipants(attendance);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load session details.');
    } finally {
      setLoading(false);
    }
  }, [sessionId, user]);

  useEffect(() => {
    void loadDetails();
  }, [loadDetails]);

  const workspacePath = session ? `/workspace/${session.id}` : '/workspace';
  const privateWorkspaceUrl =
    typeof window !== 'undefined' && session
      ? `${window.location.origin}/workspace/${session.id}`
      : workspacePath;

  async function handleCopyLink() {
    if (!session || typeof navigator === 'undefined' || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(privateWorkspaceUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Clipboard denied in restricted frame
    }
  }

  async function handleUpdateSession(targetId: string, input: UpdateSessionInput) {
    const updated = await sessionService.updateSession(targetId, input);
    setSession(updated);
    setFeedback('Session schedule and details updated.');
  }

  async function handleCancelSession(targetId: string) {
    const cancelled = await sessionService.cancelSession(targetId);
    setSession(cancelled);
    setFeedback('Session has been cancelled.');
  }

  async function handleEndSession() {
    if (!session || !accessToken) return;
    setEndingSession(true);
    setError(null);
    try {
      const result = await sessionService.endSession(session.id, accessToken);
      setSession((prev) =>
        prev
          ? {
              ...prev,
              status: 'completed',
              completedAt: result.completedAt,
              endedBy: user?.id ?? null,
            }
          : prev
      );
      const refreshedAttendance = await workspaceService.listParticipants(session.id);
      setParticipants(refreshedAttendance);
      setEndConfirmOpen(false);
      setFeedback('Session marked as completed. Both participants can now leave feedback.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to end session.');
    } finally {
      setEndingSession(false);
    }
  }

  const isMentorOwner = Boolean(session && user && session.mentorId === user.id);
  const normalizedStatus = session?.status.toLowerCase() ?? '';
  const isCancelled = normalizedStatus === 'cancelled';
  const isCompleted = normalizedStatus === 'completed';
  const canManage = isMentorOwner && !isCancelled && !isCompleted;
  const durationMinutes = session
    ? getSessionDurationMinutes(session.scheduledStart, session.scheduledEnd)
    : 0;

  return (
    <DashboardLayout
      roleView={roleView}
      breadcrumb="Dashboard / Session Details"
      headerAction={
        <Link to={dashboardPath}>
          <Button variant="outline" size="sm">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to Dashboard
          </Button>
        </Link>
      }
    >
      <div className="space-y-6">
        {feedback ? (
          <div
            role="status"
            className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
          >
            <span className="inline-flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
              {feedback}
            </span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="text-xs font-medium text-emerald-800 hover:underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        ) : null}

        {loading ? (
          <div className="space-y-4">
            <div className="h-32 rounded-xl border border-slate-200 bg-white animate-pulse" />
            <div className="h-64 rounded-xl border border-slate-200 bg-white animate-pulse" />
          </div>
        ) : error || !session ? (
          <div className="mx-auto max-w-2xl space-y-5 py-8">
            <ConfigurationNotice
              title={error ? 'Unable to load session' : 'Session unavailable'}
              description={
                error ??
                'This mentorship session does not exist or you are not an assigned participant.'
              }
            />
            <Link to={dashboardPath}>
              <Button variant="primary">Return to Dashboard</Button>
            </Link>
          </div>
        ) : (
          <>
            <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 lg:flex-row lg:items-end">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 tabular-nums">
                  <span className={`font-semibold capitalize ${getStatusLabelClass(session.status)}`}>
                    {session.status.replace('_', ' ')}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{formatSessionDate(session.scheduledStart)}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {formatSessionTime(session.scheduledStart)} –{' '}
                    {formatSessionTime(session.scheduledEnd)}
                  </span>
                  {durationMinutes > 0 ? (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{durationMinutes} min</span>
                    </>
                  ) : null}
                </div>
                <h1 className="font-display text-2xl font-bold tracking-tight text-[#0F1B38] sm:text-3xl">
                  {session.title}
                </h1>
                <div className="flex flex-wrap items-center gap-3">
                  <SessionCountdown
                    scheduledStart={session.scheduledStart}
                    scheduledEnd={session.scheduledEnd}
                    status={session.status}
                    variant="light"
                  />
                  <p className="font-mono text-xs text-slate-500">Session ID: {session.id}</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                {canManage ? (
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setEditOpen(true)}
                      className="whitespace-nowrap"
                    >
                      <CalendarClock className="h-4 w-4" aria-hidden="true" />
                      Edit / Reschedule
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setEndConfirmOpen(true)}
                      className="whitespace-nowrap border-emerald-200 text-emerald-800 hover:bg-emerald-50"
                    >
                      <SquareCheck className="h-4 w-4" aria-hidden="true" />
                      End Session
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setCancelOpen(true)}
                      className="whitespace-nowrap border-red-200 text-red-700 hover:bg-red-50 hover:text-red-800"
                    >
                      <XCircle className="h-4 w-4" aria-hidden="true" />
                      Cancel Session
                    </Button>
                  </>
                ) : null}

                {!isCancelled ? (
                  <Link to={workspacePath}>
                    <Button variant="primary" size="sm" className="whitespace-nowrap">
                      {isCompleted ? 'Open Read-Only Workspace' : 'Join Session Workspace'}
                      <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </Link>
                ) : null}
              </div>
            </div>

            <div className="grid gap-8 lg:grid-cols-12">
              <div className="space-y-8 lg:col-span-8">
                <Card>
                  <CardHeader className="border-b border-slate-100">
                    <CardTitle>Session Overview &amp; Agenda</CardTitle>
                    <CardDescription>
                      Assigned mentorship scope, schedule window, and private workspace access.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-6 pt-6">
                    <div>
                      <p className="text-xs font-medium text-slate-500">Description</p>
                      <p className="mt-1.5 text-sm leading-relaxed text-slate-700">
                        {session.description || 'No additional session agenda provided.'}
                      </p>
                    </div>

                    <div className="grid gap-4 border-t border-slate-100 pt-5 sm:grid-cols-3 tabular-nums">
                      <div>
                        <p className="text-xs font-medium text-slate-500">Date</p>
                        <p className="mt-1 text-sm font-semibold text-[#0F1B38]">
                          {formatSessionDate(session.scheduledStart)}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs font-medium text-slate-500">Start – End</p>
                        <p className="mt-1 text-sm font-semibold text-[#0F1B38]">
                          {formatSessionTime(session.scheduledStart)} –{' '}
                          {formatSessionTime(session.scheduledEnd)}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs font-medium text-slate-500">Duration</p>
                        <p className="mt-1 text-sm font-semibold text-[#0F1B38]">
                          {durationMinutes > 0 ? `${durationMinutes} minutes` : 'Custom'}
                        </p>
                      </div>
                    </div>

                    <div className="border-t border-slate-100 pt-5">
                      <p className="text-xs font-medium text-slate-500">
                        Private Session Workspace Link
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        Restricted to the assigned mentor and student via authenticated verification.
                      </p>
                      <div className="mt-2.5 flex flex-col gap-2 sm:flex-row sm:items-center">
                        <div className="flex flex-1 items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-700 overflow-x-auto">
                          <Link2 className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                          <span className="truncate">{privateWorkspaceUrl}</span>
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => void handleCopyLink()}
                          className="shrink-0"
                        >
                          {copiedLink ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                              Copy Link
                            </>
                          )}
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {isCompleted ? <SessionFeedbackSection session={session} /> : null}

                <Card>
                  <CardHeader className="border-b border-slate-100">
                    <CardTitle>Session Attendance</CardTitle>
                    <CardDescription>
                      Recorded joins and exits from session_participants.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="pt-4">
                    {participants.length === 0 ? (
                      <p className="py-4 text-sm text-slate-500">
                        No attendance entries recorded yet. Joining the workspace logs arrival and
                        departure timestamps automatically.
                      </p>
                    ) : (
                      <div className="divide-y divide-slate-100">
                        {participants.map((entry) => (
                          <div
                            key={entry.id}
                            className="flex flex-col justify-between gap-2 py-3 sm:flex-row sm:items-center"
                          >
                            <div>
                              <p className="text-sm font-medium text-[#0F1B38]">
                                {entry.profile?.displayName || 'Participant'} ·{' '}
                                <span className="capitalize text-slate-600">
                                  {entry.participantRole}
                                </span>
                              </p>
                            </div>
                            <div className="text-xs text-slate-500 tabular-nums">
                              {entry.joinedAt
                                ? `Joined ${formatSessionTime(entry.joinedAt)}`
                                : 'Invited'}
                              {entry.leftAt ? ` · Left ${formatSessionTime(entry.leftAt)}` : ''}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>

              <div className="space-y-8 lg:col-span-4">
                <Card>
                  <CardHeader className="border-b border-slate-100">
                    <CardTitle>Assigned Participants</CardTitle>
                    <CardDescription>Mentor and student paired for this 1-on-1.</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-6 pt-6">
                    {[
                      { label: 'Mentor', person: session.mentor },
                      { label: 'Student', person: session.student },
                    ].map(({ label, person }) => (
                      <div
                        key={label}
                        className="border-b border-slate-100 pb-5 last:border-b-0 last:pb-0"
                      >
                        <div className="flex items-start gap-3">
                          <Avatar
                            src={person?.avatarUrl ?? null}
                            name={person?.displayName || label}
                            size="md"
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-blue-700">{label}</p>
                            <h3 className="font-display text-sm font-semibold text-[#0F1B38]">
                              {person?.displayName || `Assigned ${label}`}
                            </h3>
                            <p className="text-xs text-slate-500">
                              {person?.timezone || 'UTC'}
                            </p>
                          </div>
                        </div>
                        {person?.bio ? (
                          <p className="mt-2.5 text-xs leading-relaxed text-slate-600">
                            {person.bio}
                          </p>
                        ) : null}
                        {person && person.skills.length > 0 ? (
                          <p className="mt-2 text-xs text-slate-700">
                            Skills: {person.skills.join(' · ')}
                          </p>
                        ) : null}
                      </div>
                    ))}
                  </CardContent>
                </Card>
              </div>
            </div>
          </>
        )}
      </div>

      {session ? (
        <>
          <ScheduleSessionModal
            open={editOpen}
            onClose={() => setEditOpen(false)}
            onSchedule={async () => {}}
            initialSession={session}
            onUpdate={handleUpdateSession}
          />
          <CancelSessionDialog
            session={cancelOpen ? session : null}
            onClose={() => setCancelOpen(false)}
            onConfirm={handleCancelSession}
          />
          <Dialog
            open={endConfirmOpen}
            onClose={() => setEndConfirmOpen(false)}
            title="End & Complete Mentorship Session"
            description="Ending this session disconnects any active video call, locks the code editor and chat in read-only mode, and opens post-session feedback."
          >
            <div className="flex items-center justify-end gap-3 pt-2">
              <Button type="button" variant="outline" onClick={() => setEndConfirmOpen(false)}>
                Keep Open
              </Button>
              <Button
                type="button"
                variant="primary"
                disabled={endingSession}
                onClick={() => void handleEndSession()}
              >
                {endingSession ? 'Completing...' : 'End Session'}
              </Button>
            </div>
          </Dialog>
        </>
      ) : null}
    </DashboardLayout>
  );
}
