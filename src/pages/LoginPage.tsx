import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { ConfigurationNotice } from '../components/common/ConfigurationNotice';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { useAuth } from '../hooks/useAuth';
import { AuthLayout } from '../layouts/AuthLayout';
import { validateLoginForm, type ValidationErrors } from '../lib/validation';

export function LoginPage() {
  const location = useLocation();
  const { signIn, user, profile, loading, isSupabaseConfigured, isPasswordRecovery } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<ValidationErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!loading && user && profile && !isPasswordRecovery) {
    const roleHome = profile.role === 'mentor' ? '/mentor' : '/student';
    const fromState = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname;
    const safeRedirect =
      fromState && fromState.startsWith('/workspace') ? fromState : roleHome;
    return <Navigate to={safeRedirect} replace />;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setServerError(null);

    const validationErrors = validateLoginForm({ email, password });
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    setSubmitting(true);
    try {
      const result = await signIn({ email, password });
      if (!result.success) {
        setServerError(result.message);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title="Welcome back to MentorConnect"
      subtitle="Sign in with your account to access upcoming mentorship sessions, profile settings, and the live session workspace."
    >
      <div className="space-y-6">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#0F1B38]">Log in to your account</h2>
          <p className="mt-1 text-sm text-slate-600">
            New to MentorConnect?{' '}
            <Link to="/register" className="font-medium text-blue-700 hover:underline">
              Create an account
            </Link>
          </p>
        </div>

        {!isSupabaseConfigured ? (
          <ConfigurationNotice
            title="Supabase Authentication is not configured"
            description="Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in your environment to enable real authentication."
          />
        ) : null}

        {serverError ? (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
          >
            {serverError}
          </div>
        ) : null}

        <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="login-email">Email address</Label>
            <Input
              id="login-email"
              type="email"
              autoComplete="email"
              placeholder="name@company.com"
              value={email}
              hasError={Boolean(errors.email)}
              onChange={(e) => {
                setEmail(e.target.value);
                if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
              }}
            />
            {errors.email ? <p className="text-xs text-red-600">{errors.email}</p> : null}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="login-password">Password</Label>
              <Link
                to="/forgot-password"
                className="text-xs font-medium text-blue-700 hover:underline"
              >
                Forgot password?
              </Link>
            </div>
            <Input
              id="login-password"
              type="password"
              autoComplete="current-password"
              placeholder="Minimum 8 characters"
              value={password}
              hasError={Boolean(errors.password)}
              onChange={(e) => {
                setPassword(e.target.value);
                if (errors.password) setErrors((prev) => ({ ...prev, password: undefined }));
              }}
            />
            {errors.password ? <p className="text-xs text-red-600">{errors.password}</p> : null}
          </div>

          <Button
            type="submit"
            variant="primary"
            className="w-full"
            disabled={submitting || !isSupabaseConfigured}
          >
            {submitting ? 'Signing in...' : 'Log In'}
          </Button>
        </form>
      </div>
    </AuthLayout>
  );
}
