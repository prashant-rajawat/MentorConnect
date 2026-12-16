import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Code2 } from 'lucide-react';
import { PLATFORM_ASSETS } from '../../lib/assets';
import { Button } from '../ui/button';

export function HeroSection() {
  const [imageError, setImageError] = useState(false);

  return (
    <section className="border-b border-slate-200 bg-white">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
        <div className="grid items-stretch gap-10 lg:grid-cols-12 lg:gap-12">
          <div className="flex flex-col justify-center lg:col-span-6">
            <p className="text-sm font-medium text-blue-700">
              1-on-1 Engineering Mentorship Platform
            </p>
            <h1 className="mt-3 font-display text-[clamp(2.25rem,4vw,3.5rem)] font-bold leading-[1.1] tracking-tight text-[#0F1B38] text-balance">
              Learn, Build and Grow with Expert Mentors.
            </h1>
            <p className="mt-5 max-w-xl text-base text-slate-600 leading-relaxed sm:text-lg">
              MentorConnect pairs learners directly with practicing software engineers in a unified
              1-on-1 workspace. Review real production code, talk face-to-face over live video, and
              keep session notes organized in one place.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link to="/register">
                <Button variant="primary" size="lg">
                  Get Started
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </Link>
              <Link to="/features">
                <Button variant="outline" size="lg">
                  Explore Features
                </Button>
              </Link>
            </div>

            <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-slate-100 pt-6 text-xs text-slate-500">
              <span>Role-based dashboards for Mentors &amp; Students</span>
              <span aria-hidden="true">·</span>
              <span>Integrated session workspace</span>
              <span aria-hidden="true">·</span>
              <span>PostgreSQL &amp; Socket.IO ready</span>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="relative h-full min-h-[280px] overflow-hidden rounded-2xl border border-slate-200 bg-slate-100">
              {!imageError ? (
                <img
                  src={PLATFORM_ASSETS.heroWorkspace}
                  alt="Mentor and student reviewing code together in a bright engineering studio"
                  referrerPolicy="no-referrer"
                  onError={() => setImageError(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full min-h-[320px] flex-col items-center justify-center bg-gradient-to-br from-[#0F1B38] to-blue-900 p-8 text-center text-white">
                  <Code2 className="h-10 w-10 text-blue-200" aria-hidden="true" />
                  <p className="mt-3 font-display text-lg font-semibold">
                    MentorConnect Live Workspace
                  </p>
                  <p className="mt-1 text-sm text-blue-100">
                    1-on-1 code review, video calling, and session chat
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
