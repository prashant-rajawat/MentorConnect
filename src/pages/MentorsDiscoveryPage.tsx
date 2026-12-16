import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  Clock,
  Search,
  Send,
  SlidersHorizontal,
  UserPlus,
  Users,
  XCircle,
} from 'lucide-react';
import { Avatar } from '../components/common/Avatar';
import { ConfigurationNotice } from '../components/common/ConfigurationNotice';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Dialog } from '../components/ui/dialog';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Textarea } from '../components/ui/textarea';
import { useAuth } from '../hooks/useAuth';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { mentorService, MigrationRequiredError } from '../services/mentorService';
import type { MentorshipRequest } from '../types/session';
import type { UserProfile } from '../types/user';

export function MentorsDiscoveryPage() {
  const { profile, session } = useAuth();
  const accessToken = session?.access_token ?? '';
  const roleView = profile?.role === 'mentor' ? 'mentor' : 'student';

  const [mentors, setMentors] = useState<UserProfile[]>([]);
  const [requests, setRequests] = useState<MentorshipRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [migrationNotice, setMigrationNotice] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [expertiseFilter, setExpertiseFilter] = useState('');
  const [minExperience, setMinExperience] = useState<number>(0);

  const [requestTarget, setRequestTarget] = useState<UserProfile | null>(null);
  const [requestMessage, setRequestMessage] = useState('');
  const [submittingRequest, setSubmittingRequest] = useState(false);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  const loadDirectory = useCallback(async () => {
    if (!accessToken) return;
    setLoading(true);
    setError(null);
    setMigrationNotice(null);

    try {
      const [mentorList, requestList] = await Promise.all([
        mentorService.listMentors(accessToken, {
          q: searchQuery,
          expertise: expertiseFilter,
          minExperience: minExperience > 0 ? minExperience : undefined,
        }),
        mentorService.listMentorshipRequests(accessToken).catch((err) => {
          if (err instanceof MigrationRequiredError) {
            setMigrationNotice(err.message);
            return [] as MentorshipRequest[];
          }
          throw err;
        }),
      ]);

      setMentors(mentorList);
      setRequests(requestList);
    } catch (err) {
      if (err instanceof MigrationRequiredError) {
        setMigrationNotice(err.message);
      } else {
        setError(err instanceof Error ? err.message : 'Unable to load mentors.');
      }
    } finally {
      setLoading(false);
    }
  }, [accessToken, searchQuery, expertiseFilter, minExperience]);

  useEffect(() => {
    void loadDirectory();
  }, [loadDirectory]);

  const requestByMentorId = useMemo(() => {
    const map = new Map<string, MentorshipRequest>();
    for (const req of requests) {
      if (!map.has(req.mentorId)) {
        map.set(req.mentorId, req);
      }
    }
    return map;
  }, [requests]);

  const availableExpertiseTags = useMemo(() => {
    const set = new Set<string>();
    for (const m of mentors) {
      for (const item of [...m.expertise, ...m.skills]) {
        if (item.trim()) set.add(item.trim());
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [mentors]);

  async function handleSendRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!requestTarget || !accessToken) return;

    setSubmittingRequest(true);
    setError(null);
    try {
      const created = await mentorService.sendMentorshipRequest(
        accessToken,
        requestTarget.id,
        requestMessage
      );
      setRequests((prev) => [created, ...prev]);
      setFeedbackMessage(`Sent mentorship request to ${requestTarget.displayName}.`);
      setRequestTarget(null);
      setRequestMessage('');
    } catch (err) {
      if (err instanceof MigrationRequiredError) {
        setMigrationNotice(err.message);
      } else {
        setError(err instanceof Error ? err.message : 'Unable to send mentorship request.');
      }
    } finally {
      setSubmittingRequest(false);
    }
  }

  async function handleCancelRequest(request: MentorshipRequest, mentorName: string) {
    if (!accessToken) return;
    setActionBusyId(request.id);
    setError(null);
    try {
      const updated = await mentorService.respondToMentorshipRequest(
        accessToken,
        request.id,
        'cancelled'
      );
      setRequests((prev) => prev.map((item) => (item.id === updated.id ? { ...item, ...updated } : item)));
      setFeedbackMessage(`Cancelled your pending request to ${mentorName}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to cancel request.');
    } finally {
      setActionBusyId(null);
    }
  }

  return (
    <DashboardLayout
      roleView={roleView}
      breadcrumb="Dashboard / Find Mentors"
      headerAction={
        <Link to={roleView === 'mentor' ? '/settings' : '/student'}>
          <Button variant="outline" size="sm">
            {roleView === 'mentor' ? 'Manage Public Profile' : 'Back to Dashboard'}
          </Button>
        </Link>
      }
    >
      <div className="space-y-8">
        <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end">
          <div>
            <p className="text-sm font-medium text-blue-700">Mentor Directory</p>
            <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-[#0F1B38] sm:text-3xl">
              Discover Engineering Mentors
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Search practicing mentors by skill, expertise area, and experience level, then send a
              1-on-1 connection request.
            </p>
          </div>
          <div className="flex items-center gap-6 text-sm tabular-nums shrink-0">
            <div>
              <p className="text-xs text-slate-500">Available Mentors</p>
              <p className="font-display text-xl font-bold text-[#0F1B38]">{mentors.length}</p>
            </div>
            <div className="h-8 w-px bg-slate-200" aria-hidden="true" />
            <div>
              <p className="text-xs text-slate-500">Connected</p>
              <p className="font-display text-xl font-bold text-[#0F1B38]">
                {requests.filter((r) => r.status === 'accepted').length}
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

        {migrationNotice ? (
          <ConfigurationNotice
            title="Database migration required for mentorship requests"
            description={migrationNotice}
          />
        ) : null}

        {error ? (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
          >
            {error}
          </div>
        ) : null}

        {/* Search & Filter Bar */}
        <Card>
          <CardContent className="pt-6">
            <div className="grid gap-4 md:grid-cols-12">
              <div className="md:col-span-5 space-y-1.5">
                <Label htmlFor="mentor-search">Search by name, bio, or skill</Label>
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <Input
                    id="mentor-search"
                    placeholder="e.g. TypeScript, System Design, Python..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-9"
                  />
                </div>
              </div>

              <div className="md:col-span-4 space-y-1.5">
                <Label htmlFor="mentor-expertise">Filter by expertise or skill</Label>
                <div className="relative">
                  <SlidersHorizontal
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <select
                    id="mentor-expertise"
                    value={expertiseFilter}
                    onChange={(e) => setExpertiseFilter(e.target.value)}
                    className="flex h-10 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                  >
                    <option value="">All expertise areas</option>
                    {availableExpertiseTags.map((tag) => (
                      <option key={tag} value={tag}>
                        {tag}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="md:col-span-3 space-y-1.5">
                <Label htmlFor="mentor-experience">Minimum experience</Label>
                <select
                  id="mentor-experience"
                  value={String(minExperience)}
                  onChange={(e) => setMinExperience(Number(e.target.value) || 0)}
                  className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  <option value="0">Any experience</option>
                  <option value="2">2+ years</option>
                  <option value="5">5+ years</option>
                  <option value="8">8+ years</option>
                </select>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Directory Results */}
        {loading ? (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((item) => (
              <div key={item} className="h-64 rounded-xl border border-slate-200 bg-white animate-pulse" />
            ))}
          </div>
        ) : mentors.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-12 text-center">
              <Users className="h-9 w-9 text-slate-300" aria-hidden="true" />
              <h2 className="mt-3 font-display text-lg font-semibold text-[#0F1B38]">
                No matching mentors found
              </h2>
              <p className="mt-1 max-w-md text-sm text-slate-600">
                Try clearing your search filters, or check back after mentors publish their
                discoverable profiles in Settings.
              </p>
              {(searchQuery || expertiseFilter || minExperience > 0) ? (
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-4"
                  onClick={() => {
                    setSearchQuery('');
                    setExpertiseFilter('');
                    setMinExperience(0);
                  }}
                >
                  Reset Filters
                </Button>
              ) : null}
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {mentors.map((mentor) => {
              const existingReq = requestByMentorId.get(mentor.id);
              const isConnected = existingReq?.status === 'accepted';
              const isPending = existingReq?.status === 'pending';
              const combinedTopics = Array.from(new Set([...mentor.expertise, ...mentor.skills]));

              return (
                <Card key={mentor.id} className="flex flex-col justify-between">
                  <CardHeader className="border-b border-slate-100">
                    <div className="flex items-start gap-3.5">
                      <Avatar src={mentor.avatarUrl} name={mentor.displayName} size="lg" />
                      <div className="min-w-0 flex-1">
                        <CardTitle className="truncate text-base">
                          <Link
                            to={`/mentors/${mentor.id}`}
                            className="hover:text-blue-700 hover:underline"
                          >
                            {mentor.displayName}
                          </Link>
                        </CardTitle>
                        <CardDescription className="mt-0.5 line-clamp-2">
                          {mentor.headline || 'Software Engineering Mentor'}
                        </CardDescription>
                        <p className="mt-1 text-xs text-slate-500 tabular-nums">
                          {mentor.timezone}
                          {mentor.yearsExperience !== null
                            ? ` · ${mentor.yearsExperience} yrs experience`
                            : ''}
                        </p>
                      </div>
                    </div>
                  </CardHeader>

                  <CardContent className="flex flex-1 flex-col justify-between gap-4 pt-5">
                    <div className="space-y-3">
                      <p className="line-clamp-3 text-sm leading-relaxed text-slate-600">
                        {mentor.bio || 'Mentor has not added a biography yet.'}
                      </p>

                      {combinedTopics.length > 0 ? (
                        <p className="text-xs text-slate-700">
                          <span className="font-medium text-slate-500">Focus: </span>
                          {combinedTopics.slice(0, 5).join(' · ')}
                        </p>
                      ) : null}

                      {mentor.availabilityNotes ? (
                        <p className="flex items-start gap-1.5 text-xs text-slate-600">
                          <CalendarClock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-700" aria-hidden="true" />
                          <span>{mentor.availabilityNotes}</span>
                        </p>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
                      <Link to={`/mentors/${mentor.id}`}>
                        <Button variant="outline" size="sm" className="whitespace-nowrap">
                          View Profile
                          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                      </Link>

                      {roleView === 'student' ? (
                        isConnected ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                            Connected
                          </span>
                        ) : isPending && existingReq ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={actionBusyId === existingReq.id}
                            onClick={() => void handleCancelRequest(existingReq, mentor.displayName)}
                            className="whitespace-nowrap border-amber-200 text-amber-800 hover:bg-amber-50"
                          >
                            <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                            {actionBusyId === existingReq.id ? 'Cancelling...' : 'Cancel Request'}
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            variant="primary"
                            size="sm"
                            onClick={() => {
                              setRequestTarget(mentor);
                              setRequestMessage('');
                            }}
                            className="whitespace-nowrap"
                          >
                            <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                            Request Mentorship
                          </Button>
                        )
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                          Mentor Profile
                        </span>
                      )}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      <Dialog
        open={Boolean(requestTarget)}
        onClose={() => setRequestTarget(null)}
        title={
          requestTarget
            ? `Request Mentorship with ${requestTarget.displayName}`
            : 'Request Mentorship'
        }
        description="Introduce your learning goals, background, and what you hope to cover in 1-on-1 sessions."
      >
        <form onSubmit={(e) => void handleSendRequest(e)} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="mentorship-request-note">Introduction &amp; goals</Label>
            <Textarea
              id="mentorship-request-note"
              rows={4}
              maxLength={1000}
              placeholder="Share what you are building, your current stack, and preferred schedule..."
              value={requestMessage}
              onChange={(e) => setRequestMessage(e.target.value)}
            />
            <p className="text-xs text-slate-500 tabular-nums">
              {requestMessage.length} / 1000 characters
            </p>
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
            <Button type="button" variant="outline" onClick={() => setRequestTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={submittingRequest}>
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              {submittingRequest ? 'Sending...' : 'Send Request'}
            </Button>
          </div>
        </form>
      </Dialog>
    </DashboardLayout>
  );
}
