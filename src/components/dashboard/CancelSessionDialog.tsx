import { useState } from 'react';
import { formatSessionDate, formatSessionTime } from '../../lib/utils';
import type { MentorshipSession } from '../../types/session';
import { Button } from '../ui/button';
import { Dialog } from '../ui/dialog';

interface CancelSessionDialogProps {
  session: MentorshipSession | null;
  onClose: () => void;
  onConfirm: (sessionId: string) => Promise<void>;
}

export function CancelSessionDialog({
  session,
  onClose,
  onConfirm,
}: CancelSessionDialogProps) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleConfirm() {
    if (!session) return;
    setSubmitting(true);
    setError(null);
    try {
      await onConfirm(session.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to cancel mentorship session.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog
      open={Boolean(session)}
      onClose={onClose}
      title="Cancel Mentorship Session"
      description="Participants will no longer be able to join the live workspace once cancelled."
    >
      {error ? (
        <div
          role="alert"
          className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800"
        >
          {error}
        </div>
      ) : null}

      {session ? (
        <div className="space-y-4">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm">
            <p className="font-display font-semibold text-[#0F1B38]">{session.title}</p>
            <p className="mt-1 text-xs text-slate-600 tabular-nums">
              {formatSessionDate(session.scheduledStart)} ·{' '}
              {formatSessionTime(session.scheduledStart)} –{' '}
              {formatSessionTime(session.scheduledEnd)}
            </p>
            <p className="mt-1 text-xs text-slate-600">
              Student: {session.student?.displayName || 'Assigned student'}
            </p>
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
            <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>
              Keep Session
            </Button>
            <Button
              type="button"
              variant="primary"
              onClick={() => void handleConfirm()}
              disabled={submitting}
              className="bg-red-700 hover:bg-red-800 focus-visible:ring-red-600"
            >
              {submitting ? 'Cancelling...' : 'Confirm Cancellation'}
            </Button>
          </div>
        </div>
      ) : null}
    </Dialog>
  );
}
