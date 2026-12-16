import { Bell, CalendarClock, Code2, MessageSquare, Star, Users, Video } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';

export function FeaturesShowcase() {
  return (
    <section id="features" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
      <div className="max-w-2xl">
        <p className="text-sm font-medium text-blue-700">Core Platform Capabilities</p>
        <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-[#0F1B38] sm:text-3xl text-balance">
          Built around how technical mentorship actually happens
        </h2>
        <p className="mt-3 text-base text-slate-600 leading-relaxed">
          Instead of juggling calendar links, external editors, and scattered chat threads, every
          1-on-1 mentorship session runs inside one authenticated workspace.
        </p>
      </div>

      <div className="mt-10 grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2 flex flex-col justify-between bg-white">
          <CardHeader>
            <div className="flex items-center justify-between gap-4">
              <span className="font-mono text-xs font-medium text-blue-700">01. Code Workspace</span>
              <Code2 className="h-5 w-5 text-[#0F1B38]" aria-hidden="true" />
            </div>
            <CardTitle className="mt-2 text-xl">Collaborative Monaco Code Editor</CardTitle>
            <CardDescription className="max-w-xl">
              Walk through JavaScript and Python exercises side-by-side with Yjs CRDT real-time
              synchronization, remote cursor presence, synchronized language switching, and debounced
              PostgreSQL persistence.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="rounded-lg border border-slate-200 bg-[#091124] p-4 font-mono text-xs text-slate-200 overflow-x-auto">
              <div className="flex items-center justify-between border-b border-white/10 pb-2 text-slate-400">
                <span>workspace.js</span>
                <span>JavaScript · Live Yjs CRDT Room</span>
              </div>
              <pre className="mt-3 leading-relaxed text-slate-100">
                <code>{`export function binarySearch(sorted, target) {
  let left = 0;
  let right = sorted.length - 1;
  while (left <= right) {
    const mid = Math.floor((left + right) / 2);
    if (sorted[mid] === target) return mid;
    if (sorted[mid] < target) left = mid + 1;
    else right = mid - 1;
  }
  return -1;
}`}</code>
              </pre>
            </div>
          </CardContent>
        </Card>

        <div className="flex flex-col gap-6">
          <Card className="flex-1 bg-white">
            <CardHeader>
              <div className="flex items-center justify-between gap-4">
                <span className="font-mono text-xs font-medium text-blue-700">02. Video &amp; Audio</span>
                <Video className="h-5 w-5 text-[#0F1B38]" aria-hidden="true" />
              </div>
              <CardTitle className="mt-2">1-on-1 WebRTC Video &amp; Screen Share</CardTitle>
              <CardDescription>
                Peer-to-peer audio/video calling and screen sharing authenticated via Socket.IO
                signaling, positioned alongside your code editor.
              </CardDescription>
            </CardHeader>
          </Card>

          <Card className="flex-1 bg-white">
            <CardHeader>
              <div className="flex items-center justify-between gap-4">
                <span className="font-mono text-xs font-medium text-blue-700">03. Messaging</span>
                <MessageSquare className="h-5 w-5 text-[#0F1B38]" aria-hidden="true" />
              </div>
              <CardTitle className="mt-2">Real-Time Session Chat</CardTitle>
              <CardDescription>
                Exchange links, architectural notes, and action items in a persistent 1-on-1 chat
                feed synchronized via Socket.IO and PostgreSQL.
              </CardDescription>
            </CardHeader>
          </Card>
        </div>
      </div>

      <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="bg-white">
          <CardHeader>
            <Users className="h-5 w-5 text-blue-700" aria-hidden="true" />
            <CardTitle className="mt-2 text-base">Mentor Discovery</CardTitle>
            <CardDescription>
              Search practicing mentors by skill, expertise, and experience, then send connection
              requests.
            </CardDescription>
          </CardHeader>
        </Card>

        <Card className="bg-white">
          <CardHeader>
            <CalendarClock className="h-5 w-5 text-blue-700" aria-hidden="true" />
            <CardTitle className="mt-2 text-base">Session Scheduling</CardTitle>
            <CardDescription>
              Book, reschedule, track attendance, and manage upcoming, completed, and cancelled
              1-on-1 windows.
            </CardDescription>
          </CardHeader>
        </Card>

        <Card className="bg-white">
          <CardHeader>
            <Bell className="h-5 w-5 text-blue-700" aria-hidden="true" />
            <CardTitle className="mt-2 text-base">Live Notifications</CardTitle>
            <CardDescription>
              Real-time alerts for connection requests, schedule updates, messages, and reminders.
            </CardDescription>
          </CardHeader>
        </Card>

        <Card className="bg-white">
          <CardHeader>
            <Star className="h-5 w-5 text-blue-700" aria-hidden="true" />
            <CardTitle className="mt-2 text-base">Ratings &amp; Feedback</CardTitle>
            <CardDescription>
              Complete sessions cleanly into read-only mode and record structured post-session
              reviews.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>

      <div className="mt-8 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white px-6 py-5">
        <div>
          <p className="font-display text-base font-semibold text-[#0F1B38]">
            Ready to start a mentorship session?
          </p>
          <p className="text-sm text-slate-600">
            Sign in as a Student or Mentor to explore the directory, scheduling, and live workspace.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Link
            to="/register"
            className="text-sm font-medium text-blue-700 hover:text-blue-900 underline underline-offset-4"
          >
            Create Account
          </Link>
          <span className="text-slate-300" aria-hidden="true">
            /
          </span>
          <Link
            to="/login"
            className="text-sm font-medium text-blue-700 hover:text-blue-900 underline underline-offset-4"
          >
            Log In
          </Link>
          <span className="text-slate-300" aria-hidden="true">
            /
          </span>
          <Link
            to="/mentors"
            className="text-sm font-medium text-blue-700 hover:text-blue-900 underline underline-offset-4"
          >
            Mentor Directory
          </Link>
        </div>
      </div>
    </section>
  );
}
