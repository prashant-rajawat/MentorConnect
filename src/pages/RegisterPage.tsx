import { useState, type FormEvent } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { GraduationCap, UserCheck } from 'lucide-react';
import { ConfigurationNotice } from '../components/common/ConfigurationNotice';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { useAuth } from '../hooks/useAuth';
import { AuthLayout } from '../layouts/AuthLayout';
import { cn } from '../lib/utils';
import { validateRegisterForm, type ValidationErrors } from '../lib/validation';
import type { UserRole } from '../types/user';

export function RegisterPage() {
  const { signUp, user, profile, loading, isSupabaseConfigured } = useAuth();

  const [role, setRole] = useState<UserRole>('student');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errors, setErrors] = useState<ValidationErrors>({});
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; message: string } | null>(
    null
  );
  const [submitting, setSubmitting] = useState(false);

  if (!loading && user && profile) {
    return <Navigate to={profile.role === 'mentor' ? '/mentor' : '/student'} replace />;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback(null);

    const validationErrors = validateRegisterForm({
      displayName,
      email,
      password,
      confirmPassword,
      role,
    });
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    setSubmitting(true);
    try {
      const result = await signUp({
        displayName,
        email,
        password,
        confirmPassword,
        role,
      });

      if (!result.success) {
        setFeedback({ type: 'error', message: result.message });
        return;
      }

      if (result.requiresEmailConfirmation) {
        setFeedback({ type: 'success', message: result.message });
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title="Start mentoring or learning with structure"
      subtitle="Choose your role as a Mentor or Student. Your profile is created automatically and secured by role-based access."
    >
      <div className="space-y-6">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#0F1B38]">Create your account</h2>
          <p className="mt-1 text-sm text-slate-600">
            Already have an account?{' '}
            <Link to="/login" className="font-medium text-blue-700 hover:underline">
              Log in
            </Link>
          </p>
        </div>

        {!isSupabaseConfigured ? (
          <ConfigurationNotice
            title="Supabase Authentication is not configured"
            description="Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to register real Student and Mentor accounts."
          />
        ) : null}

        {feedback ? (
          <div
            role="alert"
            className={cn(
              'rounded-lg border px-4 py-3 text-sm',
              feedback.type === 'error'
                ? 'border-red-200 bg-red-50 text-red-800'
                : 'border-emerald-200 bg-emerald-50 text-emerald-900'
            )}
          >
            {feedback.message}
          </div>
        ) : null}

        <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-4">
          <div className="space-y-2">
            <Label>Select your role</Label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setRole('student')}
                aria-pressed={role === 'student'}
                className={cn(
                  'flex items-center gap-3 rounded-xl border p-3.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 cursor-pointer',
                  role === 'student'
                    ? 'border-blue-700 bg-blue-50/70 text-[#0F1B38]'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                )}
              >
                <GraduationCap
                  className={cn(
                    'h-5 w-5 shrink-0',
                    role === 'student' ? 'text-blue-700' : 'text-slate-500'
                  )}
                  aria-hidden="true"
                />
                <div>
                  <p className="text-sm font-semibold">Student</p>
                  <p className="text-xs text-slate-500">Learn with a mentor</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setRole('mentor')}
                aria-pressed={role === 'mentor'}
                className={cn(
                  'flex items-center gap-3 rounded-xl border p-3.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 cursor-pointer',
                  role === 'mentor'
                    ? 'border-blue-700 bg-blue-50/70 text-[#0F1B38]'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                )}
              >
                <UserCheck
                  className={cn(
                    'h-5 w-5 shrink-0',
                    role === 'mentor' ? 'text-blue-700' : 'text-slate-500'
                  )}
                  aria-hidden="true"
                />
                <div>
                  <p className="text-sm font-semibold">Mentor</p>
                  <p className="text-xs text-slate-500">Guide 1-on-1 sessions</p>
                </div>
              </button>
            </div>
            {errors.role ? <p className="text-xs text-red-600">{errors.role}</p> : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="register-name">Display name</Label>
            <Input
              id="register-name"
              type="text"
              autoComplete="name"
              placeholder="Alex Rivera"
              value={displayName}
              hasError={Boolean(errors.displayName)}
              onChange={(e) => {
                setDisplayName(e.target.value);
                if (errors.displayName) setErrors((prev) => ({ ...prev, displayName: undefined }));
              }}
            />
            {errors.displayName ? (
              <p className="text-xs text-red-600">{errors.displayName}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="register-email">Email address</Label>
            <Input
              id="register-email"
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

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="register-password">Password</Label>
              <Input
                id="register-password"
                type="password"
                autoComplete="new-password"
                placeholder="8+ chars, letters & numbers"
                value={password}
                hasError={Boolean(errors.password)}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (errors.password) setErrors((prev) => ({ ...prev, password: undefined }));
                }}
              />
              {errors.password ? <p className="text-xs text-red-600">{errors.password}</p> : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="register-confirm-password">Confirm password</Label>
              <Input
                id="register-confirm-password"
                type="password"
                autoComplete="new-password"
                placeholder="Repeat password"
                value={confirmPassword}
                hasError={Boolean(errors.confirmPassword)}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  if (errors.confirmPassword)
                    setErrors((prev) => ({ ...prev, confirmPassword: undefined }));
                }}
              />
              {errors.confirmPassword ? (
                <p className="text-xs text-red-600">{errors.confirmPassword}</p>
              ) : null}
            </div>
          </div>

          <Button
            type="submit"
            variant="primary"
            className="w-full"
            disabled={submitting || !isSupabaseConfigured}
          >
            {submitting
              ? 'Creating account...'
              : `Create ${role === 'mentor' ? 'Mentor' : 'Student'} Account`}
          </Button>
        </form>
      </div>
    </AuthLayout>
  );
}
