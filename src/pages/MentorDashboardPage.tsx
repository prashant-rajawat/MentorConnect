import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, CalendarPlus, CheckCircle2, Settings } from 'lucide-react';
import { Avatar } from '../components/common/Avatar';
import { CancelSessionDialog } from '../components/dashboard/CancelSessionDialog';
import { MentorFeedbackPanel } from '../components/dashboard/MentorFeedbackPanel';
import { MentorshipRequestsPanel } from '../components/dashboard/MentorshipRequestsPanel';
import { ProfileSection } from '../components/dashboard/ProfileSection';
import { ScheduleSessionModal } from '../components/dashboard/ScheduleSessionModal';
import { SessionListItem } from '../components/dashboard/SessionListItem';
import { SessionCountdown } from '../components/workspace/SessionCountdown';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { useAuth } from '../hooks/useAuth';
import { useSessions } from '../hooks/useSessions';
import { DashboardLayout } from '../layouts/DashboardLayout';
import type { CreateSessionInput, MentorshipSession, UpdateSessionInput } from '../types/session';

export function MentorDashboardPage() {
  const { profile, user } = useAuth();
  const {
    upcomingSessions,
    pastSessions,
    cancelledSessions,
    loading,
    error,
    scheduleSession,
    updateSession,
    cancelSession,
  } = useSessions();

  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [preselectedStudentId, setPreselectedStudentId] = useState<string | undefined>(undefined);
  const [editingSession, setEditingSession] = useState<MentorshipSession | null>(null);
  const [cancellingSession, setCancellingSession] = useState<MentorshipSession | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  const mentorName = profile?.displayName || user?.email || 'Mentor';
  const nextSession = upcomingSessions[0] ?? null;
  const activeStudent = nextSession?.student ?? pastSessions[0]?.student ?? null;

  async function handleSchedule(input: CreateSessionInput) {
    const created = await scheduleSession(input);
    setFeedbackMessage(`Scheduled "${created.title}".`);
  }

  async function handleUpdate(sessionId: string, input: UpdateSessionInput) {
    const updated = await updateSession(sessionId, input);
    setFeedbackMessage(`Updated "${updated.title}".`);
  }

  async function handleConfirmCancel(sessionId: string) {
    const cancelled = await cancelSession(sessionId);
    setFeedbackMessage(`Cancelled "${cancelled.title}".`);
  }

  function openNewSessionModal(studentId?: string) {
    setEditingSession(null);
    setPreselectedStudentId(studentId);
    setScheduleOpen(true);
  }

  return (
    <DashboardLayout
      roleView="mentor"
      breadcrumb="Dashboard / Mentor"
      headerAction={
        <Button
          variant="primary"
          size="sm"
          onClick={() => openNewSessionModal()}
          className="whitespace-nowrap"
        >
          <CalendarPlus className="h-4 w-4" aria-hidden="true" />
          Schedule Session
        </Button>
      }
    >
      <div className="space-y-8">
        <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end">
          <div>
            <p className="text-sm font-medium text-blue-700">Mentor Workspace Overview</p>
            <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-[#0F1B38] sm:text-3xl">
              Welcome back, {mentorName}
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Review student requests, schedule 1-on-1 sessions, and launch live workspaces.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              {nextSession ? (
                <>
                  <SessionCountdown
                    scheduledStart={nextSession.scheduledStart}
                    scheduledEnd={nextSession.scheduledEnd}
                    status={nextSession.status}
                  />
                  <Link to={`/workspace/${nextSession.id}`}>
                    <Button variant="outline" size="sm" className="whitespace-nowrap">
                      Join Next Session
                      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  </Link>
                </>
              ) : null}
              <Link to="/settings">
                <Button variant="ghost" size="sm" className="whitespace-nowrap">
                  <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                  Availability &amp; Profile
                </Button>
              </Link>
            </div>
          </div>

          <div className="flex items-center gap-6 text-sm tabular-nums shrink-0">
            <div>
              <p className="text-xs text-slate-500">Upcoming</p>
              <p className="font-display text-xl font-bold text-[#0F1B38]">
                {upcomingSessions.length}
              </p>
            </div>
            <div className="h-8 w-px bg-slate-200" aria-hidden="true" />
            <div>
              <p className="text-xs text-slate-500">Completed / Past</p>
              <p className="font-display text-xl font-bold text-[#0F1B38]">
                {pastSessions.length}
              </p>
            </div>
            <div className="h-8 w-px bg-slate-200" aria-hidden="true" />
            <div>
              <p className="text-xs text-slate-500">Cancelled</p>
              <p className="font-display text-xl font-bold text-[#0F1B38]">
                {cancelledSessions.length}
              </p>
            </div>
          </div>
        </div>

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

        {error ? (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
          >
            {error}
          </div>
        ) : null}

        <div className="grid gap-8 lg:grid-cols-12">
          <div className="space-y-8 lg:col-span-8">
            <MentorshipRequestsPanel
              roleView="mentor"
              onScheduleWithStudent={(studentId) => openNewSessionModal(studentId)}
            />

            <Card>
              <CardHeader className="flex flex-row items-center justify-between gap-4 border-b border-slate-100">
                <div>
                  <CardTitle>Upcoming Sessions</CardTitle>
                  <CardDescription>
                    Scheduled 1-on-1 mentoring sessions with assigned students.
                  </CardDescription>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => openNewSessionModal()}
                  className="whitespace-nowrap"
                >
                  Schedule Session
                </Button>
              </CardHeader>
              <CardContent className="pt-2">
                {loading ? (
                  <div className="space-y-4 py-4">
                    <div className="h-14 rounded-lg bg-slate-100 animate-pulse" />
                    <div className="h-14 rounded-lg bg-slate-100 animate-pulse" />
                  </div>
                ) : upcomingSessions.length === 0 ? (
                  <p className="py-6 text-sm text-slate-500">
                    No upcoming sessions scheduled. Click Schedule Session to assign an existing
                    student.
                  </p>
                ) : (
                  <div>
                    {upcomingSessions.map((session) => (
                      <SessionListItem
                        key={session.id}
                        session={session}
                        perspective="mentor"
                        showJoinButton
                        onEdit={(target) => {
                          setEditingSession(target);
                          setPreselectedStudentId(undefined);
                          setScheduleOpen(true);
                        }}
                        onCancel={(target) => setCancellingSession(target)}
                      />
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="border-b border-slate-100">
                <CardTitle>Past Sessions</CardTitle>
                <CardDescription>
                  Completed sessions or scheduled windows that have ended.
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-2">
                {loading ? (
                  <div className="space-y-4 py-4">
                    <div className="h-14 rounded-lg bg-slate-100 animate-pulse" />
                  </div>
                ) : pastSessions.length === 0 ? (
                  <p className="py-6 text-sm text-slate-500">No past sessions recorded yet.</p>
                ) : (
                  <div>
                    {pastSessions.map((session) => (
                      <SessionListItem
                        key={session.id}
                        session={session}
                        perspective="mentor"
                      />
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="border-b border-slate-100">
                <CardTitle>Cancelled Sessions</CardTitle>
                <CardDescription>Sessions cancelled prior to completion.</CardDescription>
              </CardHeader>
              <CardContent className="pt-2">
                {loading ? (
                  <div className="space-y-4 py-4">
                    <div className="h-14 rounded-lg bg-slate-100 animate-pulse" />
                  </div>
                ) : cancelledSessions.length === 0 ? (
                  <p className="py-6 text-sm text-slate-500">No cancelled sessions.</p>
                ) : (
                  <div>
                    {cancelledSessions.map((session) => (
                      <SessionListItem
                        key={session.id}
                        session={session}
                        perspective="mentor"
                      />
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          <div className="space-y-8 lg:col-span-4">
            <MentorFeedbackPanel />

            <Card>
              <CardHeader className="border-b border-slate-100">
                <CardTitle>Student Information</CardTitle>
                <CardDescription>Student from your upcoming or recent sessions.</CardDescription>
              </CardHeader>
              <CardContent className="pt-6">
                {activeStudent ? (
                  <div className="space-y-4">
                    <div className="flex items-start gap-3.5">
                      <Avatar
                        src={activeStudent.avatarUrl}
                        name={activeStudent.displayName}
                        size="lg"
                      />
                      <div className="min-w-0">
                        <h3 className="font-display text-base font-semibold text-[#0F1B38]">
                          {activeStudent.displayName}
                        </h3>
                        <p className="text-xs text-slate-500">
                          Student · {activeStudent.timezone}
                        </p>
                      </div>
                    </div>

                    {activeStudent.bio ? (
                      <div className="border-t border-slate-100 pt-3">
                        <p className="text-xs font-medium text-slate-500">Bio &amp; Goals</p>
                        <p className="mt-1 text-sm text-slate-600 leading-relaxed">
                          {activeStudent.bio}
                        </p>
                      </div>
                    ) : null}

                    {activeStudent.skills.length > 0 ? (
                      <div className="border-t border-slate-100 pt-3">
                        <p className="text-xs font-medium text-slate-500">Skills</p>
                        <p className="mt-1 text-sm text-slate-800">
                          {activeStudent.skills.join(' · ')}
                        </p>
                      </div>
                    ) : null}
                  </div>
                ) : (
                  <p className="text-sm text-slate-500">
                    Student details will appear here once you schedule a session.
                  </p>
                )}
              </CardContent>
            </Card>

            <ProfileSection />
          </div>
        </div>
      </div>

      <ScheduleSessionModal
        open={scheduleOpen}
        onClose={() => {
          setScheduleOpen(false);
          setEditingSession(null);
          setPreselectedStudentId(undefined);
        }}
        onSchedule={handleSchedule}
        initialSession={editingSession}
        preselectedStudentId={preselectedStudentId}
        onUpdate={handleUpdate}
      />

      <CancelSessionDialog
        session={cancellingSession}
        onClose={() => setCancellingSession(null)}
        onConfirm={handleConfirmCancel}
      />
    </DashboardLayout>
  );
}
