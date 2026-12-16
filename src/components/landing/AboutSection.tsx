import { Link } from 'react-router-dom';
import { Button } from '../ui/button';

export function AboutSection() {
  return (
    <section id="about" className="border-t border-slate-200 bg-white">
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
        <div className="grid gap-10 lg:grid-cols-12 lg:items-start">
          <div className="lg:col-span-5">
            <p className="text-sm font-medium text-blue-700">About MentorConnect</p>
            <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-[#0F1B38] sm:text-3xl text-balance">
              Designed for intentional, repeatable 1-on-1 progress
            </h2>
          </div>

          <div className="lg:col-span-7 space-y-5 text-base text-slate-600 leading-relaxed">
            <p>
              Great mentorship depends on continuity. Students need clear visibility into upcoming
              sessions, past feedback, and mentor background, while mentors need streamlined tools
              to schedule sessions and focus on teaching rather than administrative overhead.
            </p>
            <p>
              MentorConnect organizes every relationship around structured 1-on-1 sessions. Each
              scheduled meeting opens into a dedicated workspace combining participant context,
              shared code editing, live video communication, and session-scoped chat.
            </p>
            <div className="pt-2 flex flex-wrap gap-3">
              <Link to="/register">
                <Button variant="primary">Create an Account</Button>
              </Link>
              <Link to="/about">
                <Button variant="ghost">Read Platform Overview</Button>
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
