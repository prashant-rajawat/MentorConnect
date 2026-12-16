import { formatSessionDate, formatSessionTime } from '../../lib/utils';
import type { MentorshipSession, SessionParticipant } from '../../types/session';
import { Avatar } from '../common/Avatar';

interface ParticipantsSidebarProps {
  session: MentorshipSession;
  participants: SessionParticipant[];
}

function AttendanceSummary({
  userId,
  participants,
}: {
  userId: string;
  participants: SessionParticipant[];
}) {
  const record = participants.find((p) => p.userId === userId);
  if (!record || !record.joinedAt) {
    return <p className="mt-1 text-xs text-slate-400">Not joined yet</p>;
  }
  if (record.leftAt) {
    return (
      <p className="mt-1 text-xs text-slate-500 tabular-nums">
        Last left {formatSessionTime(record.leftAt)}
      </p>
    );
  }
  return (
    <p className="mt-1 text-xs font-medium text-emerald-700 tabular-nums">
      Joined {formatSessionTime(record.joinedAt)}
    </p>
  );
}

export function ParticipantsSidebar({ session, participants }: ParticipantsSidebarProps) {
  const mentorName = session.mentor?.displayName ?? 'Assigned Mentor';
  const studentName = session.student?.displayName ?? 'Assigned Student';

  return (
    <aside
      aria-label="Session participants and details"
      className="flex flex-col gap-6 rounded-xl border border-slate-200 bg-white p-5"
    >
      <div>
        <p className="text-xs font-medium text-blue-700">Participants</p>
        <h2 className="mt-1 font-display text-base font-semibold text-[#0F1B38]">
          1-on-1 Session Roster
        </h2>
      </div>

      <div className="space-y-4 border-t border-slate-100 pt-4">
        <div className="flex items-start gap-3">
          <Avatar src={session.mentor?.avatarUrl} name={mentorName} size="md" />
          <div className="min-w-0">
            <p className="text-xs font-medium text-blue-700">Mentor</p>
            <p className="truncate font-display text-sm font-semibold text-slate-900">
              {mentorName}
            </p>
            <p className="text-xs text-slate-500">{session.mentor?.timezone ?? 'UTC'}</p>
            <AttendanceSummary userId={session.mentorId} participants={participants} />
          </div>
        </div>

        <div className="flex items-start gap-3 border-t border-slate-100 pt-4">
          <Avatar src={session.student?.avatarUrl} name={studentName} size="md" />
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-600">Student</p>
            <p className="truncate font-display text-sm font-semibold text-slate-900">
              {studentName}
            </p>
            <p className="text-xs text-slate-500">{session.student?.timezone ?? 'UTC'}</p>
            <AttendanceSummary userId={session.studentId} participants={participants} />
          </div>
        </div>
      </div>

      <div className="space-y-2 border-t border-slate-100 pt-4">
        <h3 className="font-display text-sm font-semibold text-slate-900">Session Schedule</h3>
        <p className="text-xs text-slate-500 tabular-nums">
          {formatSessionDate(session.scheduledStart)} · {formatSessionTime(session.scheduledStart)}{' '}
          – {formatSessionTime(session.scheduledEnd)}
        </p>
        {session.description ? (
          <p className="text-sm text-slate-600 leading-relaxed">{session.description}</p>
        ) : (
          <p className="text-xs text-slate-400">No session description provided.</p>
        )}
      </div>
    </aside>
  );
}
