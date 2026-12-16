import { Link } from 'react-router-dom';
import { ArrowUpRight, Compass, Settings } from 'lucide-react';
import { Avatar } from '../components/common/Avatar';
import { MentorshipRequestsPanel } from '../components/dashboard/MentorshipRequestsPanel';
import { ProfileSection } from '../components/dashboard/ProfileSection';
import { SessionListItem } from '../components/dashboard/SessionListItem';
import { SessionCountdown } from '../components/workspace/SessionCountdown';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { useAuth } from '../hooks/useAuth';
import { useSessions } from '../hooks/useSessions';
import { DashboardLayout } from '../layouts/DashboardLayout';

export function StudentDashboardPage() {
  const { profile, user } = useAuth();
  const { upcomingSessions, pastSessions, cancelledSessions, loading, error } = useSessions();

  const studentName = profile?.displayName || user?.email || 'Student';
  const nextSession = upcomingSessions[0];
  const assignedMentor =
    nextSession?.mentor ?? pastSessions[0]?.mentor ?? cancelledSessions[0]?.mentor ?? null;

  return (
    <DashboardLayout
      roleView="student"
      breadcrumb="Dashboard / Student"
      headerAction={
        nextSession ? (
          <Link to={`/workspace/${nextSession.id}`}>
            <Button variant="primary" size="sm" className="whitespace-nowrap">
              Join Session
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </Link>
        ) : (
          <Link to="/mentors">
            <Button variant="primary" size="sm" className="whitespace-nowrap">
              <Compass className="h-4 w-4" aria-hidden="true" />
              Find Mentors
            </Button>
          </Link>
        )
      }
    >
      <div className="space-y-8">
        <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end">
          <div>
            <p className="text-sm font-medium text-blue-700">Student Workspace Overview</p>
            <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-[#0F1B38] sm:text-3xl">
              Welcome back, {studentName}
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Discover mentors, review upcoming sessions, and launch live 1-on-1 workspaces.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              {nextSession ? (
                <SessionCountdown
                  scheduledStart={nextSession.scheduledStart}
                  scheduledEnd={nextSession.scheduledEnd}
                  status={nextSession.status}
                />
              ) : null}
              <Link to="/mentors">
                <Button variant="outline" size="sm" className="whitespace-nowrap">
                  <Compass className="h-3.5 w-3.5" aria-hidden="true" />
                  Browse Mentor Directory
                </Button>
              </Link>
              <Link to="/settings">
                <Button variant="ghost" size="sm" className="whitespace-nowrap">
                  <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                  Profile &amp; Goals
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
            <Card>
              <CardHeader className="border-b border-slate-100">
                <CardTitle>Upcoming Sessions</CardTitle>
                <CardDescription>
                  Scheduled 1-on-1 sessions ready to review or launch into the workspace.
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-2">
                {loading ? (
                  <div className="space-y-4 py-4">
                    <div className="h-14 rounded-lg bg-slate-100 animate-pulse" />
                    <div className="h-14 rounded-lg bg-slate-100 animate-pulse" />
                  </div>
                ) : upcomingSessions.length === 0 ? (
                  <p className="py-6 text-sm text-slate-500">
                    No upcoming sessions scheduled yet. Explore the{' '}
                    <Link to="/mentors" className="font-medium text-blue-700 hover:underline">
                      Mentor Directory
                    </Link>{' '}
                    to connect with a mentor.
                  </p>
                ) : (
                  <div>
                    {upcomingSessions.map((session) => (
                      <SessionListItem
                        key={session.id}
                        session={session}
                        perspective="student"
                        showJoinButton
                      />
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            <MentorshipRequestsPanel roleView="student" />

            <Card>
              <CardHeader className="border-b border-slate-100">
                <CardTitle>Previous Sessions</CardTitle>
                <CardDescription>
                  Completed or past 1-on-1 sessions. Open Details to submit feedback.
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-2">
                {loading ? (
                  <div className="space-y-4 py-4">
                    <div className="h-14 rounded-lg bg-slate-100 animate-pulse" />
                  </div>
                ) : pastSessions.length === 0 ? (
                  <p className="py-6 text-sm text-slate-500">No previous sessions recorded yet.</p>
                ) : (
                  <div>
                    {pastSessions.map((session) => (
                      <SessionListItem
                        key={session.id}
                        session={session}
                        perspective="student"
                      />
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            {cancelledSessions.length > 0 ? (
              <Card>
                <CardHeader className="border-b border-slate-100">
                  <CardTitle>Cancelled Sessions</CardTitle>
                  <CardDescription>Sessions cancelled by your mentor.</CardDescription>
                </CardHeader>
                <CardContent className="pt-2">
                  <div>
                    {cancelledSessions.map((session) => (
                      <SessionListItem
                        key={session.id}
                        session={session}
                        perspective="student"
                      />
                    ))}
                  </div>
                </CardContent>
              </Card>
            ) : null}
          </div>

          <div className="space-y-8 lg:col-span-4">
            <Card>
              <CardHeader className="border-b border-slate-100">
                <CardTitle>Mentor Information</CardTitle>
                <CardDescription>Mentor from your scheduled 1-on-1 sessions.</CardDescription>
              </CardHeader>
              <CardContent className="pt-6">
                {assignedMentor ? (
                  <div className="space-y-4">
                    <div className="flex items-start gap-3.5">
                      <Avatar
                        src={assignedMentor.avatarUrl}
                        name={assignedMentor.displayName}
                        size="lg"
                      />
                      <div className="min-w-0">
                        <h3 className="font-display text-base font-semibold text-[#0F1B38]">
                          <Link
                            to={`/mentors/${assignedMentor.id}`}
                            className="hover:text-blue-700 hover:underline"
                          >
                            {assignedMentor.displayName}
                          </Link>
                        </h3>
                        <p className="text-xs text-slate-500">
                          Mentor · {assignedMentor.timezone}
                        </p>
                      </div>
                    </div>

                    {assignedMentor.bio ? (
                      <p className="text-sm text-slate-600 leading-relaxed">{assignedMentor.bio}</p>
                    ) : null}

                    {assignedMentor.skills.length > 0 ? (
                      <div className="border-t border-slate-100 pt-3">
                        <p className="text-xs font-medium text-slate-500">Skills</p>
                        <p className="mt-1 text-sm text-slate-800">
                          {assignedMentor.skills.join(' · ')}
                        </p>
                      </div>
                    ) : null}
                  </div>
                ) : (
                  <p className="text-sm text-slate-500">
                    Your mentor details will appear here once a session is scheduled.
                  </p>
                )}
              </CardContent>
            </Card>

            <ProfileSection />
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
