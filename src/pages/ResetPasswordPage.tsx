import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ConfigurationNotice } from '../components/common/ConfigurationNotice';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { useAuth } from '../hooks/useAuth';
import { AuthLayout } from '../layouts/AuthLayout';
import { cn } from '../lib/utils';
import { validateResetPasswordForm, type ValidationErrors } from '../lib/validation';

export function ResetPasswordPage() {
  const navigate = useNavigate();
  const { updatePassword, session, profile, loading, isSupabaseConfigured } = useAuth();

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errors, setErrors] = useState<ValidationErrors>({});
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; message: string } | null>(
    null
  );
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback(null);

    const validationErrors = validateResetPasswordForm(password, confirmPassword);
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    setSubmitting(true);
    try {
      const result = await updatePassword(password);
      setFeedback({
        type: result.success ? 'success' : 'error',
        message: result.message,
      });

      if (result.success) {
        const target = profile?.role === 'mentor' ? '/mentor' : '/student';
        window.setTimeout(() => {
          navigate(session ? target : '/login', { replace: true });
        }, 1200);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title="Set a new password"
      subtitle="Choose a strong password for your MentorConnect account."
    >
      <div className="space-y-6">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#0F1B38]">Reset password</h2>
          <p className="mt-1 text-sm text-slate-600">
            <Link to="/login" className="font-medium text-blue-700 hover:underline">
              Return to login
            </Link>
          </p>
        </div>

        {!isSupabaseConfigured ? (
          <ConfigurationNotice
            title="Supabase Authentication is not configured"
            description="Password updates require a valid Supabase recovery session."
          />
        ) : loading ? (
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
            Verifying your password recovery session...
          </div>
        ) : !session ? (
          <ConfigurationNotice
            title="Recovery session required"
            description="Open this page from the password reset link sent to your email inbox. If your link expired, request a new one on the Forgot Password page."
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
            <Label htmlFor="reset-password">New password</Label>
            <Input
              id="reset-password"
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
            <Label htmlFor="reset-confirm-password">Confirm new password</Label>
            <Input
              id="reset-confirm-password"
              type="password"
              autoComplete="new-password"
              placeholder="Repeat new password"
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

          <Button
            type="submit"
            variant="primary"
            className="w-full"
            disabled={submitting || !isSupabaseConfigured || !session}
          >
            {submitting ? 'Updating password...' : 'Update Password'}
          </Button>
        </form>
      </div>
    </AuthLayout>
  );
}
