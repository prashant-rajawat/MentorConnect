import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Navbar } from '../components/common/Navbar';

interface AuthLayoutProps {
  title: string;
  subtitle: string;
  children: ReactNode;
}

export function AuthLayout({ title, subtitle, children }: AuthLayoutProps) {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      <Navbar />
      <main className="flex flex-1 items-center justify-center px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid w-full max-w-5xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm lg:grid-cols-12">
          <div className="flex flex-col justify-between bg-[#0F1B38] p-8 text-white lg:col-span-5 lg:p-10">
            <div>
              <Link to="/" className="font-display text-lg font-bold tracking-tight text-white">
                MentorConnect
              </Link>
              <h1 className="mt-8 font-display text-2xl font-bold tracking-tight text-white text-balance sm:text-3xl">
                {title}
              </h1>
              <p className="mt-3 text-sm text-slate-300 leading-relaxed">{subtitle}</p>
            </div>

            <div className="mt-10 border-t border-white/15 pt-6 text-xs text-slate-300 space-y-2">
              <p className="font-medium text-white">Built for focused 1-on-1 collaboration</p>
              <p>
                Structured sessions, shared code workspace, and role-specific dashboards for mentors
                and students.
              </p>
            </div>
          </div>

          <div className="p-8 lg:col-span-7 lg:p-10">{children}</div>
        </div>
      </main>
    </div>
  );
}
