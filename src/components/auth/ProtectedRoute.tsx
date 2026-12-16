import type { ReactNode } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { ConfigurationNotice } from '../common/ConfigurationNotice';
import { Button } from '../ui/button';
import { useAuth } from '../../hooks/useAuth';
import { PublicLayout } from '../../layouts/PublicLayout';
import type { UserRole } from '../../types/user';

interface ProtectedRouteProps {
  allowedRoles?: UserRole[];
  children: ReactNode;
}

export function ProtectedRoute({ allowedRoles, children }: ProtectedRouteProps) {
  const location = useLocation();
  const { user, profile, loading, isSupabaseConfigured, refreshProfile, signOut } = useAuth();

  if (!isSupabaseConfigured) {
    return (
      <PublicLayout>
        <div className="mx-auto max-w-2xl px-4 py-16 sm:px-6">
          <ConfigurationNotice
            title="Supabase Configuration Required"
            description="Private dashboards and session workspaces require a connected Supabase project. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in your environment, then sign in."
          />
          <div className="mt-6 flex flex-wrap gap-3">
            <Link to="/login">
              <Button variant="primary">Go to Login</Button>
            </Link>
            <Link to="/">
              <Button variant="outline">Back to Home</Button>
            </Link>
          </div>
        </div>
      </PublicLayout>
    );
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="text-center space-y-2">
          <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-slate-300 border-t-[#0F1B38]" />
          <p className="text-sm font-medium text-slate-600">Verifying your session...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (!profile) {
    return (
      <PublicLayout>
        <div className="mx-auto max-w-lg px-4 py-16 text-center space-y-4">
          <h1 className="font-display text-xl font-bold text-[#0F1B38]">
            Loading your MentorConnect profile
          </h1>
          <p className="text-sm text-slate-600">
            Your account is signed in, but your profile record is still initializing or could not
            be retrieved.
          </p>
          <div className="flex justify-center gap-3">
            <Button variant="primary" onClick={() => void refreshProfile()}>
              Retry Profile Sync
            </Button>
            <Button variant="outline" onClick={() => void signOut()}>
              Sign Out
            </Button>
          </div>
        </div>
      </PublicLayout>
    );
  }

  if (allowedRoles && !allowedRoles.includes(profile.role)) {
    const targetDashboard = profile.role === 'mentor' ? '/mentor' : '/student';
    return <Navigate to={targetDashboard} replace />;
  }

  return <>{children}</>;
}
