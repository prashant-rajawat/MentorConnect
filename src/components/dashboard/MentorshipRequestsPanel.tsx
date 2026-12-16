import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarPlus,
  Check,
  CheckCircle2,
  Clock,
  UserPlus,
  X,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { formatSessionDate } from '../../lib/utils';
import { mentorService, MigrationRequiredError } from '../../services/mentorService';
import type { MentorshipRequest } from '../../types/session';
import { Avatar } from '../common/Avatar';
import { ConfigurationNotice } from '../common/ConfigurationNotice';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';

interface MentorshipRequestsPanelProps {
  roleView: 'mentor' | 'student';
  onScheduleWithStudent?: (studentId: string) => void;
}

export function MentorshipRequestsPanel({
  roleView,
  onScheduleWithStudent,
}: MentorshipRequestsPanelProps) {
  const { session } = useAuth();
  const accessToken = session?.access_token ?? '';

  const [requests, setRequests] = useState<MentorshipRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [migrationRequired, setMigrationRequired] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadRequests = useCallback(async () => {
    if (!accessToken) return;
    setLoading(true);
    setError(null);
    setMigrationRequired(null);

    try {
      const list = await mentorService.listMentorshipRequests(accessToken);
      setRequests(list);
    } catch (err) {
      if (err instanceof MigrationRequiredError) {
        setMigrationRequired(err.message);
      } else {
        setError(err instanceof Error ? err.message : 'Unable to load mentorship requests.');
      }
    } finally {
      setLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    void loadRequests();
  }, [loadRequests]);

  async function handleAction(
    requestId: string,
    status: 'accepted' | 'rejected' | 'cancelled'
  ) {
    if (!accessToken) return;
    setBusyId(requestId);
    setError(null);

    try {
      const updated = await mentorService.respondToMentorshipRequest(
        accessToken,
        requestId,
        status
      );
      setRequests((prev) =>
        prev.map((item) => (item.id === updated.id ? { ...item, ...updated } : item))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update mentorship request.');
    } finally {
      setBusyId(null);
    }
  }

  const pendingRequests = requests.filter((r) => r.status === 'pending');
  const acceptedConnections = requests.filter((r) => r.status === 'accepted');

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-4 border-b border-slate-100">
        <div>
          <CardTitle>
            {roleView === 'mentor' ? 'Mentorship Requests & Students' : 'Mentorship Connections'}
          </CardTitle>
          <CardDescription>
            {roleView === 'mentor'
              ? 'Review incoming student requests and manage active 1-on-1 connections.'
              : 'Track pending requests and connected mentors.'}
          </CardDescription>
        </div>

        {roleView === 'student' ? (
          <Link to="/mentors">
            <Button variant="outline" size="sm" className="whitespace-nowrap">
              <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
              Find Mentors
            </Button>
          </Link>
        ) : null}
      </CardHeader>

      <CardContent className="space-y-6 pt-5">
        {migrationRequired ? (
          <ConfigurationNotice
            title="Apply database migration for mentorship requests"
            description={migrationRequired}
          />
        ) : error ? (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800"
          >
            {error}
          </div>
        ) : loading ? (
          <div className="space-y-3">
            <div className="h-14 rounded-lg bg-slate-100 animate-pulse" />
            <div className="h-14 rounded-lg bg-slate-100 animate-pulse" />
          </div>
        ) : (
          <>
            {/* Pending Requests */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-semibold text-[#0F1B38]">
                  {roleView === 'mentor' ? 'Incoming Pending Requests' : 'Pending Outgoing Requests'}
                </h3>
                <span className="text-xs font-medium text-slate-500 tabular-nums">
                  {pendingRequests.length}
                </span>
              </div>

              {pendingRequests.length === 0 ? (
                <p className="text-xs text-slate-500">
                  {roleView === 'mentor'
                    ? 'No pending student connection requests right now.'
                    : 'No pending mentorship requests.'}
                </p>
              ) : (
                <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                  {pendingRequests.map((req) => {
                    const person = roleView === 'mentor' ? req.student : req.mentor;
                    const displayName =
                      person?.displayName || (roleView === 'mentor' ? 'Student' : 'Mentor');

                    return (
                      <div
                        key={req.id}
                        className="flex flex-col justify-between gap-3 p-3.5 sm:flex-row sm:items-center"
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <Avatar src={person?.avatarUrl} name={displayName} size="sm" />
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#0F1B38] truncate">
                              {displayName}
                            </p>
                            <p className="text-xs text-slate-500 tabular-nums">
                              Requested {formatSessionDate(req.createdAt)}
                            </p>
                            {req.message ? (
                              <p className="mt-1 text-xs text-slate-600 line-clamp-2">
                                “{req.message}”
                              </p>
                            ) : null}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {roleView === 'mentor' ? (
                            <>
                              <Button
                                type="button"
                                variant="primary"
                                size="sm"
                                disabled={busyId === req.id}
                                onClick={() => void handleAction(req.id, 'accepted')}
                                className="whitespace-nowrap"
                              >
                                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                Accept
                              </Button>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={busyId === req.id}
                                onClick={() => void handleAction(req.id, 'rejected')}
                                className="whitespace-nowrap border-red-200 text-red-700 hover:bg-red-50"
                              >
                                <X className="h-3.5 w-3.5" aria-hidden="true" />
                                Reject
                              </Button>
                            </>
                          ) : (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={busyId === req.id}
                              onClick={() => void handleAction(req.id, 'cancelled')}
                              className="whitespace-nowrap"
                            >
                              <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                              Cancel
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Connected Mentors / Students */}
            <div className="space-y-3 border-t border-slate-100 pt-5">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-semibold text-[#0F1B38]">
                  {roleView === 'mentor' ? 'Connected Students' : 'Connected Mentors'}
                </h3>
                <span className="text-xs font-medium text-slate-500 tabular-nums">
                  {acceptedConnections.length}
                </span>
              </div>

              {acceptedConnections.length === 0 ? (
                <p className="text-xs text-slate-500">
                  {roleView === 'mentor'
                    ? 'Accepted student mentorship connections will appear here.'
                    : 'Browse the Mentor Directory to connect with a mentor.'}
                </p>
              ) : (
                <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                  {acceptedConnections.map((conn) => {
                    const person = roleView === 'mentor' ? conn.student : conn.mentor;
                    const displayName =
                      person?.displayName || (roleView === 'mentor' ? 'Student' : 'Mentor');

                    return (
                      <div
                        key={conn.id}
                        className="flex flex-col justify-between gap-3 p-3.5 sm:flex-row sm:items-center"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <Avatar src={person?.avatarUrl} name={displayName} size="sm" />
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#0F1B38] truncate">
                              {displayName}
                            </p>
                            <p className="flex items-center gap-1.5 text-xs text-emerald-700">
                              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Connected · {person?.timezone ?? 'UTC'}</span>
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {roleView === 'mentor' && onScheduleWithStudent ? (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => onScheduleWithStudent(conn.studentId)}
                              className="whitespace-nowrap"
                            >
                              <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
                              Schedule Session
                            </Button>
                          ) : roleView === 'student' ? (
                            <Link to={`/mentors/${conn.mentorId}`}>
                              <Button variant="outline" size="sm" className="whitespace-nowrap">
                                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                                View Mentor
                              </Button>
                            </Link>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
