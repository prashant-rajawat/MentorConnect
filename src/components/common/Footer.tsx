import { Link } from 'react-router-dom';

export function Footer() {
  return (
    <footer className="border-t border-slate-200 bg-white">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-4">
          <div className="md:col-span-2">
            <Link
              to="/"
              className="font-display text-lg font-bold tracking-tight text-[#0F1B38]"
            >
              MentorConnect
            </Link>
            <p className="mt-3 max-w-md text-sm text-slate-600 leading-relaxed">
              Structured 1-on-1 engineering mentorship uniting collaborative code review, WebRTC
              video calling, real-time session chat, and mentor discovery in one focused workspace.
            </p>
          </div>

          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900">Platform</h3>
            <ul className="mt-3 space-y-2.5 text-sm text-slate-600">
              <li>
                <Link to="/" className="hover:text-[#0F1B38] transition-colors">
                  Home
                </Link>
              </li>
              <li>
                <Link to="/about" className="hover:text-[#0F1B38] transition-colors">
                  About
                </Link>
              </li>
              <li>
                <Link to="/features" className="hover:text-[#0F1B38] transition-colors">
                  Features
                </Link>
              </li>
              <li>
                <Link to="/login" className="hover:text-[#0F1B38] transition-colors">
                  Login
                </Link>
              </li>
              <li>
                <Link to="/register" className="hover:text-[#0F1B38] transition-colors">
                  Sign Up
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900">Workspace</h3>
            <ul className="mt-3 space-y-2.5 text-sm text-slate-600">
              <li>
                <Link to="/mentors" className="hover:text-[#0F1B38] transition-colors">
                  Mentor Directory
                </Link>
              </li>
              <li>
                <Link to="/student" className="hover:text-[#0F1B38] transition-colors">
                  Student Dashboard
                </Link>
              </li>
              <li>
                <Link to="/mentor" className="hover:text-[#0F1B38] transition-colors">
                  Mentor Dashboard
                </Link>
              </li>
              <li>
                <Link to="/settings" className="hover:text-[#0F1B38] transition-colors">
                  Profile &amp; Settings
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-4 border-t border-slate-100 pt-6 text-xs text-slate-500 sm:flex-row sm:items-center">
          <p>© {new Date().getFullYear()} MentorConnect. All rights reserved.</p>
          <p>1-on-1 Engineering Mentorship Platform</p>
        </div>
      </div>
    </footer>
  );
}
