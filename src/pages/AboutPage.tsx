import { Link } from 'react-router-dom';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { PublicLayout } from '../layouts/PublicLayout';

export function AboutPage() {
  return (
    <PublicLayout>
      <section className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <p className="text-sm font-medium text-blue-700">About MentorConnect</p>
          <h1 className="mt-2 max-w-3xl font-display text-3xl font-bold tracking-tight text-[#0F1B38] sm:text-4xl text-balance">
            Structured 1-on-1 technical mentorship without fragmented tools
          </h1>
          <p className="mt-4 max-w-2xl text-base text-slate-600 leading-relaxed">
            MentorConnect brings mentor discovery, session scheduling, collaborative code editing,
            peer-to-peer video calling, and session messaging together in a single secure workspace.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid gap-6 md:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle>Role-Specific Portals</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-slate-600 leading-relaxed">
              Students discover mentors, request connections, join live sessions, and leave
              feedback. Mentors review requests, schedule sessions, and guide learners 1-on-1.
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Supabase Auth &amp; Row Level Security</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-slate-600 leading-relaxed">
              Every session room, code snapshot, chat feed, and mentorship request is scoped to
              authenticated participants with PostgreSQL Row Level Security and JWT verification.
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Real-Time Collaboration Stack</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-slate-600 leading-relaxed">
              Built with Monaco Editor, Yjs CRDT synchronization, authenticated Socket.IO rooms,
              and 1-on-1 WebRTC video and screen sharing.
            </CardContent>
          </Card>
        </div>

        <div className="mt-10 flex flex-wrap gap-4">
          <Link to="/register">
            <Button variant="primary">Get Started</Button>
          </Link>
          <Link to="/features">
            <Button variant="outline">Explore Features</Button>
          </Link>
        </div>
      </section>
    </PublicLayout>
  );
}
