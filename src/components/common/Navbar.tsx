import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { cn } from '../../lib/utils';
import { Button } from '../ui/button';
import { NotificationBell } from './NotificationBell';

export function Navbar() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { user, profile, signOut } = useAuth();
  const navigate = useNavigate();

  const dashboardPath = profile?.role === 'mentor' ? '/mentor' : '/student';

  const navLinks = user
    ? [
        { label: 'Home', to: '/' },
        { label: 'About', to: '/about' },
        { label: 'Features', to: '/features' },
        { label: 'Mentors', to: '/mentors' },
        { label: 'Dashboard', to: dashboardPath },
      ]
    : [
        { label: 'Home', to: '/' },
        { label: 'About', to: '/about' },
        { label: 'Features', to: '/features' },
        { label: 'Login', to: '/login' },
      ];

  async function handleLogout() {
    await signOut();
    setMobileMenuOpen(false);
    navigate('/login');
  }

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
        <Link
          to="/"
          className="font-display text-lg font-bold tracking-tight text-[#0F1B38] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
        >
          MentorConnect
        </Link>

        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600"
        >
          {navLinks.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                cn(
                  'whitespace-nowrap shrink-0 py-1 transition-colors hover:text-[#0F1B38]',
                  isActive
                    ? 'text-[#0F1B38] underline decoration-blue-600 decoration-2 underline-offset-8'
                    : 'text-slate-600'
                )
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          {user ? <NotificationBell /> : null}

          <div className="hidden md:block">
            {user ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => void handleLogout()}
                className="whitespace-nowrap"
              >
                Log Out
              </Button>
            ) : (
              <Link to="/register">
                <Button variant="primary" size="sm" className="whitespace-nowrap">
                  Sign Up
                </Button>
              </Link>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-700 md:hidden hover:bg-slate-50"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileMenuOpen ? (
        <div className="border-t border-slate-200 bg-white px-4 py-4 md:hidden">
          <nav aria-label="Mobile navigation" className="flex flex-col gap-2">
            {navLinks.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                onClick={() => setMobileMenuOpen(false)}
                className={({ isActive }) =>
                  cn(
                    'rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-blue-50 text-[#0F1B38]'
                      : 'text-slate-700 hover:bg-slate-50'
                  )
                }
              >
                {item.label}
              </NavLink>
            ))}
            <div className="pt-2">
              {user ? (
                <Button
                  variant="outline"
                  className="w-full"
                  onClick={() => void handleLogout()}
                >
                  Log Out
                </Button>
              ) : (
                <Link to="/register" onClick={() => setMobileMenuOpen(false)}>
                  <Button variant="primary" className="w-full">
                    Sign Up
                  </Button>
                </Link>
              )}
            </div>
          </nav>
        </div>
      ) : null}
    </header>
  );
}
