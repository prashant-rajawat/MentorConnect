import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Code2,
  Columns2,
  Info,
  Maximize2,
  MessageSquare,
  SquareCheck,
  Users,
  Video,
} from 'lucide-react';
import { ConfigurationNotice } from '../components/common/ConfigurationNotice';
import { Button } from '../components/ui/button';
import { Dialog } from '../components/ui/dialog';
import { CollaborativeCodeEditor } from '../components/workspace/CollaborativeCodeEditor';
import { ParticipantsSidebar } from '../components/workspace/ParticipantsSidebar';
import { SessionChatPanel } from '../components/workspace/SessionChatPanel';
import { SessionCountdown } from '../components/workspace/SessionCountdown';
import { SessionTimer } from '../components/workspace/SessionTimer';
import { VideoCallPanel } from '../components/workspace/VideoCallPanel';
import { useAuth } from '../hooks/useAuth';
import { WorkspaceLayout } from '../layouts/WorkspaceLayout';
import { sessionService } from '../services/sessionService';
import { workspaceService } from '../services/workspaceService';
import type { MentorshipSession, SessionParticipant } from '../types/session';

type MobileWorkspaceTab = 'code' | 'video' | 'chat' | 'roster';
type DesktopWorkspaceLayout = 'balanced' | 'focus_editor';

export function SessionWorkspacePage() {
  const { sessionId } = useParams<{ sessionId?: string }>();
  const navigate = useNavigate();
  const { user, profile, session: authSession } = useAuth();

  const [session, setSession] = useState<MentorshipSession | null>(null);
  const [participants, setParticipants] = useState<SessionParticipant[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attendanceError, setAttendanceError] = useState<string | null>(null);
  const [accessNotice, setAccessNotice] = useState<string | null>(null);
  const [accessBlocked, setAccessBlocked] = useState(false);
  const [backendReadOnly, setBackendReadOnly] = useState(false);

  const [mobileTab, setMobileTab] = useState<MobileWorkspaceTab>('code');
  const [desktopLayout, setDesktopLayout] = useState<DesktopWorkspaceLayout>('balanced');
  const [endDialogOpen, setEndDialogOpen] = useState(false);
  const [endingSession, setEndingSession] = useState(false);
  const [completionBanner, setCompletionBanner] = useState<string | null>(null);

  const accessTokenRef = useRef<string>(authSession?.access_token ?? '');
  accessTokenRef.current = authSession?.access_token ?? '';

  const dashboardPath = profile?.role === 'mentor' ? '/mentor' : '/student';

  useEffect(() => {
    if (!user) return;
    let active = true;
    setLoading(true);
    setError(null);
    setAccessBlocked(false);
    setAccessNotice(null);
    setAttendanceError(null);
    setCompletionBanner(null);

    async function loadWorkspaceSession() {
      try {
        let target: MentorshipSession | null = null;
        if (sessionId) {
          target = await sessionService.getSessionById(sessionId);
        } else {
          const all = await sessionService.listSessionsForUser(user!.id);
          target = all.find((item) => item.status.toLowerCase() !== 'cancelled') ?? all[0] ?? null;
        }

        if (!active) return;

        if (!target) {
          setSession(null);
          setLoading(false);
          return;
        }

        if (target.mentorId !== user!.id && target.studentId !== user!.id) {
          setSession(null);
          setError('Only the assigned mentor and student can access this session workspace.');
          setLoading(false);
          return;
        }

        setSession(target);

        const accessToken = accessTokenRef.current;
        if (accessToken) {
          const validation = await sessionService.validateAndJoinSession(target.id, accessToken);
          if (!active) return;

          if (!validation.allowed) {
            setAccessBlocked(true);
            setError(validation.reason ?? 'You cannot join this session at this time.');
            setLoading(false);
            return;
          }

          setBackendReadOnly(validation.readOnly);
          if (validation.status && validation.status !== target.status) {
            setSession((prev) => (prev ? { ...prev, status: validation.status! } : prev));
          }
          if (validation.reason) {
            setAccessNotice(validation.reason);
          }
        } else if (profile) {
          try {
            await workspaceService.recordParticipantJoin(target.id, user!.id, profile.role);
          } catch (attErr) {
            if (active) {
              setAttendanceError(
                attErr instanceof Error
                  ? attErr.message
                  : 'Attendance could not be recorded for this session.'
              );
            }
          }
        }

        const participantRows = await workspaceService.listParticipants(target.id);
        if (active) {
          setParticipants(participantRows);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to load mentorship session.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadWorkspaceSession();

    return () => {
      active = false;
    };
  }, [sessionId, user, profile]);

  useEffect(() => {
    if (!session || accessBlocked) return;
    const handlePageHide = () => {
      const token = accessTokenRef.current;
      if (token) {
        void sessionService.leaveSessionOnBackend(session.id, token, true);
      }
    };
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [session, accessBlocked]);

  const handleExitWorkspace = useCallback(async () => {
    if (session && user && !accessBlocked) {
      const token = accessTokenRef.current;
      if (token) {
        await sessionService.leaveSessionOnBackend(session.id, token, false);
      } else {
        try {
          await workspaceService.recordParticipantLeave(session.id, user.id);
        } catch {
          // Leave cleanly even if session window RLS already closed
        }
      }
    }
    navigate(dashboardPath);
  }, [session, user, accessBlocked, navigate, dashboardPath]);

  const handleRemoteSessionEnded = useCallback(
    async (payload: { sessionId: string; endedBy: string; completedAt: string }) => {
      setSession((prev) =>
        prev
          ? {
              ...prev,
              status: 'completed',
              completedAt: payload.completedAt,
              endedBy: payload.endedBy,
            }
          : prev
      );
      setBackendReadOnly(true);
      setCompletionBanner(
        'This mentorship session was marked completed. The workspace is now read-only and ready for post-session feedback.'
      );
      const updatedAttendance = await workspaceService.listParticipants(payload.sessionId).catch(() => null);
      if (updatedAttendance) {
        setParticipants(updatedAttendance);
      }
    },
    []
  );

  async function handleConfirmEndSession() {
    if (!session || !accessTokenRef.current) return;
    setEndingSession(true);
    try {
      const result = await sessionService.endSession(session.id, accessTokenRef.current);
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
      setBackendReadOnly(true);
      setEndDialogOpen(false);
      setCompletionBanner(
        'Session completed. Call disconnected and workspace switched to read-only.'
      );
      const updatedAttendance = await workspaceService.listParticipants(session.id).catch(() => null);
      if (updatedAttendance) {
        setParticipants(updatedAttendance);
      }
    } catch (err) {
      setAccessNotice(err instanceof Error ? err.message : 'Unable to end session.');
    } finally {
      setEndingSession(false);
    }
  }

  const isClosedStatus =
    session?.status.toLowerCase() === 'cancelled' ||
    session?.status.toLowerCase() === 'completed';
  const effectiveReadOnly = isClosedStatus || backendReadOnly;
  const isMentorOwner = Boolean(session && user && session.mentorId === user.id);

  const topBar = (
    <div className="mx-auto flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
      <div className="flex items-center gap-3 min-w-0">
        <Button
          variant="outline"
          size="sm"
          onClick={() => void handleExitWorkspace()}
          className="border-white/20 bg-transparent text-white hover:bg-white/10 hover:text-white whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Exit Workspace
        </Button>

        <div className="min-w-0">
          <p className="truncate font-display text-sm font-semibold text-white">
            {session ? session.title : 'MentorConnect Workspace'}
          </p>
          <p className="text-xs text-slate-300 capitalize">
            {session ? `Status: ${session.status.replace('_', ' ')}` : 'Session Room'}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        {session ? (
          <SessionCountdown
            scheduledStart={session.scheduledStart}
            scheduledEnd={session.scheduledEnd}
            status={session.status}
            variant="dark"
          />
        ) : null}

        <SessionTimer />

        {session ? (
          <div className="hidden lg:flex items-center rounded-lg border border-white/15 bg-white/5 p-0.5">
            <button
              type="button"
              onClick={() => setDesktopLayout('balanced')}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                desktopLayout === 'balanced'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Columns2 className="h-3.5 w-3.5" aria-hidden="true" />
              Balanced
            </button>
            <button
              type="button"
              onClick={() => setDesktopLayout('focus_editor')}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                desktopLayout === 'focus_editor'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
              Focus Code
            </button>
          </div>
        ) : null}

        {session ? (
          <Link to={`/sessions/${session.id}`}>
            <Button
              variant="outline"
              size="sm"
              className="border-white/20 bg-transparent text-white hover:bg-white/10 hover:text-white whitespace-nowrap"
            >
              <Info className="h-4 w-4" aria-hidden="true" />
              Details
            </Button>
          </Link>
        ) : null}

        {session && isMentorOwner && !isClosedStatus ? (
          <Button
            type="button"
            variant="accent"
            size="sm"
            onClick={() => setEndDialogOpen(true)}
            className="whitespace-nowrap"
          >
            <SquareCheck className="h-4 w-4" aria-hidden="true" />
            End Session
          </Button>
        ) : null}
      </div>
    </div>
  );

  if (loading) {
    return (
      <WorkspaceLayout topBar={topBar}>
        <div className="mx-auto max-w-[1600px] px-4 py-12 sm:px-6 lg:px-8">
          <div className="h-96 rounded-xl border border-slate-200 bg-white animate-pulse" />
        </div>
      </WorkspaceLayout>
    );
  }

  if (error || accessBlocked || !session) {
    return (
      <WorkspaceLayout topBar={topBar}>
        <div className="mx-auto max-w-2xl px-4 py-16 sm:px-6 space-y-5">
          <ConfigurationNotice
            title={
              accessBlocked
                ? 'Session cannot be joined'
                : error
                  ? 'Unable to access session workspace'
                  : 'Session not found'
            }
            description={
              error ??
              'This session either does not exist or you do not have permission to access it.'
            }
          />
          <div className="flex flex-wrap items-center gap-3">
            <Link to={dashboardPath}>
              <Button variant="primary">Return to Dashboard</Button>
            </Link>
            {session ? (
              <Link to={`/sessions/${session.id}`}>
                <Button variant="outline">View Session Details</Button>
              </Link>
            ) : null}
          </div>
        </div>
      </WorkspaceLayout>
    );
  }

  return (
    <WorkspaceLayout topBar={topBar}>
      <div className="mx-auto max-w-[1600px] px-4 py-5 sm:px-6 lg:px-8 space-y-4">
        {attendanceError ? (
          <ConfigurationNotice title="Session attendance notice" description={attendanceError} />
        ) : null}

        {completionBanner ? (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
          >
            <span className="inline-flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
              {completionBanner}
            </span>
            <Link to={`/sessions/${session.id}`}>
              <Button variant="primary" size="sm">
                Leave Session Feedback
              </Button>
            </Link>
          </div>
        ) : null}

        {accessNotice || isClosedStatus ? (
          <ConfigurationNotice
            title={`Session ${session.status.replace('_', ' ')}`}
            description={
              accessNotice ??
              'This mentorship session is closed. Code editing and messaging are read-only.'
            }
          />
        ) : null}

        {/* Mobile/Tablet Workspace Panel Switcher */}
        <div
          role="tablist"
          aria-label="Workspace panels"
          className="grid grid-cols-4 gap-1.5 rounded-xl border border-slate-200 bg-white p-1 lg:hidden"
        >
          {(
            [
              { id: 'code', label: 'Code', icon: Code2 },
              { id: 'video', label: 'Video', icon: Video },
              { id: 'chat', label: 'Chat', icon: MessageSquare },
              { id: 'roster', label: 'Roster', icon: Users },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = mobileTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setMobileTab(tab.id)}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#0F1B38] text-white'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="grid gap-5 lg:grid-cols-12 lg:items-start">
          {/* Roster Sidebar */}
          <div
            className={`${
              mobileTab === 'roster' ? 'block' : 'hidden'
            } ${desktopLayout === 'focus_editor' ? 'lg:hidden' : 'lg:block lg:col-span-3'}`}
          >
            <ParticipantsSidebar session={session} participants={participants} />
          </div>

          {/* Collaborative Monaco Code Editor */}
          <div
            className={`${
              mobileTab === 'code' ? 'block' : 'hidden'
            } lg:block ${desktopLayout === 'focus_editor' ? 'lg:col-span-8' : 'lg:col-span-6'}`}
          >
            <CollaborativeCodeEditor
              sessionId={session.id}
              sessionTitle={session.title}
              readOnly={effectiveReadOnly}
            />
          </div>

          {/* Video Call + Real-Time Chat */}
          <div
            className={`${
              mobileTab === 'video' || mobileTab === 'chat' ? 'flex' : 'hidden'
            } lg:flex flex-col gap-5 ${
              desktopLayout === 'focus_editor' ? 'lg:col-span-4' : 'lg:col-span-3'
            }`}
          >
            <div className={`${mobileTab === 'video' ? 'block' : 'hidden'} lg:block`}>
              <VideoCallPanel
                sessionId={session.id}
                mentor={session.mentor}
                student={session.student}
                readOnly={effectiveReadOnly}
              />
            </div>

            <div className={`${mobileTab === 'chat' ? 'block' : 'hidden'} lg:block`}>
              <SessionChatPanel
                sessionId={session.id}
                readOnly={effectiveReadOnly}
                onSessionEnded={(payload) => void handleRemoteSessionEnded(payload)}
              />
            </div>
          </div>
        </div>
      </div>

      <Dialog
        open={endDialogOpen}
        onClose={() => setEndDialogOpen(false)}
        title="End & Complete Session"
        description="Completing this session closes the live video call, sets the code editor and chat to read-only, and lets both participants submit feedback."
      >
        <div className="flex items-center justify-end gap-3 pt-2">
          <Button type="button" variant="outline" onClick={() => setEndDialogOpen(false)}>
            Continue Session
          </Button>
          <Button
            type="button"
            variant="primary"
            disabled={endingSession}
            onClick={() => void handleConfirmEndSession()}
          >
            {endingSession ? 'Completing...' : 'End Session'}
          </Button>
        </div>
      </Dialog>
    </WorkspaceLayout>
  );
}
