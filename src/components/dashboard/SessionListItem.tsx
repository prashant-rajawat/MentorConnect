import { Link } from 'react-router-dom';
import { ArrowUpRight, CalendarClock, Eye, XCircle } from 'lucide-react';
import { formatSessionDate, formatSessionTime, getSessionDurationMinutes } from '../../lib/utils';
import type { MentorshipSession } from '../../types/session';
import { Button } from '../ui/button';

interface SessionListItemProps {
  session: MentorshipSession;
  perspective: 'student' | 'mentor';
  showJoinButton?: boolean;
  onEdit?: (session: MentorshipSession) => void;
  onCancel?: (session: MentorshipSession) => void;
}

function getStatusColorClass(status: string): string {
  const normalized = status.toLowerCase();
  if (normalized === 'cancelled') return 'text-red-700';
  if (normalized === 'completed') return 'text-slate-600';
  if (normalized === 'in_progress') return 'text-emerald-700';
  return 'text-blue-700';
}

export function SessionListItem({
  session,
  perspective,
  showJoinButton = false,
  onEdit,
  onCancel,
}: SessionListItemProps) {
  const counterpart = perspective === 'student' ? session.mentor : session.student;
  const counterpartName = counterpart?.displayName || 'Assigned participant';
  const counterpartLabel = perspective === 'student' ? 'Mentor' : 'Student';
  const durationMinutes = getSessionDurationMinutes(session.scheduledStart, session.scheduledEnd);
  const normalizedStatus = session.status.toLowerCase();
  const isCancelled = normalizedStatus === 'cancelled';
  const isCompleted = normalizedStatus === 'completed';
  const canModify = perspective === 'mentor' && !isCancelled && !isCompleted;

  return (
    <div className="flex flex-col justify-between gap-4 border-b border-slate-100 py-4 last:border-b-0 lg:flex-row lg:items-center">
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 tabular-nums">
          <span className={`font-semibold capitalize ${getStatusColorClass(session.status)}`}>
            {session.status.replace('_', ' ')}
          </span>
          <span aria-hidden="true">·</span>
          <span>{formatSessionDate(session.scheduledStart)}</span>
          <span aria-hidden="true">·</span>
          <span>
            {formatSessionTime(session.scheduledStart)} – {formatSessionTime(session.scheduledEnd)}
          </span>
          {durationMinutes > 0 ? (
            <>
              <span aria-hidden="true">·</span>
              <span>{durationMinutes} min</span>
            </>
          ) : null}
        </div>

        <h4 className="font-display text-base font-semibold text-[#0F1B38] truncate">
          <Link to={`/sessions/${session.id}`} className="hover:text-blue-700 hover:underline">
            {session.title}
          </Link>
        </h4>

        <p className="text-sm text-slate-600">
          {counterpartLabel}: <span className="font-medium text-slate-800">{counterpartName}</span>
          {session.description ? (
            <>
              <span className="mx-2 text-slate-300" aria-hidden="true">
                |
              </span>
              <span className="text-slate-500">{session.description}</span>
            </>
          ) : null}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        <Link to={`/sessions/${session.id}`}>
          <Button variant="outline" size="sm" className="whitespace-nowrap">
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            Details
          </Button>
        </Link>

        {canModify && onEdit ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onEdit(session)}
            className="whitespace-nowrap"
          >
            <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
            Reschedule
          </Button>
        ) : null}

        {canModify && onCancel ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onCancel(session)}
            className="whitespace-nowrap text-red-700 hover:bg-red-50 hover:text-red-800"
          >
            <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
            Cancel
          </Button>
        ) : null}

        {!isCancelled && showJoinButton ? (
          <Link to={`/workspace/${session.id}`}>
            <Button variant="primary" size="sm" className="whitespace-nowrap">
              Join Session
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </Link>
        ) : !isCancelled ? (
          <Link to={`/workspace/${session.id}`}>
            <Button variant="ghost" size="sm" className="whitespace-nowrap text-blue-700">
              View Workspace
            </Button>
          </Link>
        ) : null}
      </div>
    </div>
  );
}
