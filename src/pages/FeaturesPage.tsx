import { Link } from 'react-router-dom';
import { FeaturesShowcase } from '../components/landing/FeaturesShowcase';
import { Button } from '../components/ui/button';
import { PublicLayout } from '../layouts/PublicLayout';

export function FeaturesPage() {
  return (
    <PublicLayout>
      <section className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
          <p className="text-sm font-medium text-blue-700">Platform Features</p>
          <h1 className="mt-2 max-w-3xl font-display text-3xl font-bold tracking-tight text-[#0F1B38] sm:text-4xl text-balance">
            Everything needed for productive 1-on-1 engineering sessions
          </h1>
          <p className="mt-4 max-w-2xl text-base text-slate-600 leading-relaxed">
            Explore the collaborative editor, WebRTC video room, real-time chat, mentor directory,
            and lifecycle tracking built into MentorConnect.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link to="/register">
              <Button variant="primary">Create Free Account</Button>
            </Link>
            <Link to="/login">
              <Button variant="outline">Log In to Workspace</Button>
            </Link>
          </div>
        </div>
      </section>

      <FeaturesShowcase />
    </PublicLayout>
  );
}
