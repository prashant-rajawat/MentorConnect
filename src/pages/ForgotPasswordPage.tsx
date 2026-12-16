import { useState, type FormEvent } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { ConfigurationNotice } from '../components/common/ConfigurationNotice';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { useAuth } from '../hooks/useAuth';
import { AuthLayout } from '../layouts/AuthLayout';
import { cn } from '../lib/utils';
import { validateEmail } from '../lib/validation';

export function ForgotPasswordPage() {
  const { requestPasswordReset, user, profile, loading, isSupabaseConfigured } = useAuth();

  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState<string | undefined>(undefined);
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

    const err = validateEmail(email);
    setEmailError(err);
    if (err) return;

    setSubmitting(true);
    try {
      const result = await requestPasswordReset(email);
      setFeedback({
        type: result.success ? 'success' : 'error',
        message: result.message,
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title="Reset your MentorConnect password"
      subtitle="Enter the email address associated with your account and we will send a password recovery link."
    >
      <div className="space-y-6">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#0F1B38]">Forgot password</h2>
          <p className="mt-1 text-sm text-slate-600">
            Remembered your password?{' '}
            <Link to="/login" className="font-medium text-blue-700 hover:underline">
              Back to login
            </Link>
          </p>
        </div>

        {!isSupabaseConfigured ? (
          <ConfigurationNotice
            title="Supabase Authentication is not configured"
            description="Password recovery emails require VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY."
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
          <div className="space-y-1.5">
            <Label htmlFor="forgot-email">Email address</Label>
            <Input
              id="forgot-email"
              type="email"
              autoComplete="email"
              placeholder="name@company.com"
              value={email}
              hasError={Boolean(emailError)}
              onChange={(e) => {
                setEmail(e.target.value);
                if (emailError) setEmailError(undefined);
              }}
            />
            {emailError ? <p className="text-xs text-red-600">{emailError}</p> : null}
          </div>

          <Button
            type="submit"
            variant="primary"
            className="w-full"
            disabled={submitting || !isSupabaseConfigured}
          >
            {submitting ? 'Sending recovery link...' : 'Send Reset Link'}
          </Button>
        </form>
      </div>
    </AuthLayout>
  );
}
