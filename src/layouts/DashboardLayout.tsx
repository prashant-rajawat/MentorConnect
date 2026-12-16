import { useState, type ReactNode } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Bell,
  Compass,
  GraduationCap,
  Home,
  LogOut,
  Menu,
  Settings,
  UserCheck,
  X,
} from 'lucide-react';
import { Avatar } from '../components/common/Avatar';
import { NotificationBell } from '../components/common/NotificationBell';
import { Button } from '../components/ui/button';
import { useNotifications } from '../contexts/NotificationContext';
import { useAuth } from '../hooks/useAuth';
import { cn } from '../lib/utils';

interface DashboardLayoutProps {
  roleView: 'student' | 'mentor';
  breadcrumb: string;
  headerAction?: ReactNode;
  children: ReactNode;
}

export function DashboardLayout({
  roleView,
  breadcrumb,
  headerAction,
  children,
}: DashboardLayoutProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { user, profile, signOut } = useAuth();
  const { unreadCount } = useNotifications();
  const navigate = useNavigate();

  const roleItem =
    roleView === 'mentor'
      ? {
          label: 'Mentor Dashboard',
          to: '/mentor',
          icon: UserCheck,
        }
      : {
          label: 'Student Dashboard',
          to: '/student',
          icon: GraduationCap,
        };

  const navItems = [
    roleItem,
    {
      label: roleView === 'mentor' ? 'Mentor Directory' : 'Find Mentors',
      to: '/mentors',
      icon: Compass,
    },
    {
      label: 'Notifications',
      to: '/notifications',
      icon: Bell,
      badge: unreadCount > 0 ? unreadCount : undefined,
    },
    {
      label: 'Profile & Settings',
      to: '/settings',
      icon: Settings,
    },
    {
      label: 'Public Home',
      to: '/',
      icon: Home,
    },
  ];

  async function handleLogout() {
    await signOut();
    navigate('/login');
  }

  const displayName = profile?.displayName || user?.email || 'Signed-in User';

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-[#0F1B38] px-4 py-6 text-slate-100">
      <div>
        <div className="flex items-center justify-between px-2">
          <Link to="/" className="font-display text-lg font-bold tracking-tight text-white">
            MentorConnect
          </Link>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close sidebar"
            className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mt-6 px-2 text-xs font-medium text-slate-400">
          {roleView === 'mentor' ? 'Mentor Portal' : 'Student Portal'}
        </p>

        <nav aria-label="Dashboard navigation" className="mt-2 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/' || item.to === '/mentor' || item.to === '/student'}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  cn(
                    'flex items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap',
                    isActive
                      ? 'bg-blue-700 text-white'
                      : 'text-slate-300 hover:bg-white/10 hover:text-white'
                  )
                }
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{item.label}</span>
                </span>
                {'badge' in item && item.badge ? (
                  <span className="rounded bg-white/15 px-1.5 py-0.5 text-[11px] font-semibold text-white tabular-nums">
                    {item.badge}
                  </span>
                ) : null}
              </NavLink>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-white/15 pt-4 px-2 space-y-3">
        <Link
          to="/settings"
          onClick={() => setSidebarOpen(false)}
          className="flex items-center gap-3 rounded-lg p-1.5 transition-colors hover:bg-white/10"
        >
          <Avatar src={profile?.avatarUrl ?? null} name={displayName} size="sm" />
          <div className="min-w-0 text-xs text-slate-300">
            <p className="truncate font-medium text-white">{displayName}</p>
            <p className="mt-0.5 truncate capitalize text-slate-400">
              {profile?.role ?? roleView}
            </p>
          </div>
        </Link>

        <Button
          variant="outline"
          size="sm"
          onClick={() => void handleLogout()}
          className="w-full justify-start border-white/20 bg-transparent text-white hover:bg-white/10 hover:text-white whitespace-nowrap"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          Log Out
        </Button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      <aside className="hidden w-64 shrink-0 lg:block">{sidebarContent}</aside>

      {sidebarOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/50"
            onClick={() => setSidebarOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-64 shrink-0">{sidebarContent}</aside>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation sidebar"
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-700 lg:hidden hover:bg-slate-50"
            >
              <Menu className="h-5 w-5" />
            </button>
            <p className="truncate text-sm font-medium text-slate-600">{breadcrumb}</p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <NotificationBell />
            {headerAction}
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
