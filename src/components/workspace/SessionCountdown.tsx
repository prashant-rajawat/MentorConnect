import { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';

interface SessionCountdownProps {
  scheduledStart: string;
  scheduledEnd: string;
  status: string;
  variant?: 'dark' | 'light';
}

function formatRemaining(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (days > 0) {
    return `${days}d ${hours}h ${minutes}m`;
  }
  const hh = String(hours).padStart(2, '0');
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  return hours > 0 ? `${hh}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function SessionCountdown({
  scheduledStart,
  scheduledEnd,
  status,
  variant = 'light',
}: SessionCountdownProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const normalized = status.toLowerCase();
  const startMs = new Date(scheduledStart).getTime();
  const endMs = new Date(scheduledEnd).getTime();

  let label = 'Scheduled';
  let valueText = '';

  if (normalized === 'cancelled') {
    label = 'Session Cancelled';
  } else if (normalized === 'completed') {
    label = 'Session Completed';
  } else if (!Number.isNaN(startMs) && nowMs < startMs) {
    label = 'Starts in';
    valueText = formatRemaining(startMs - nowMs);
  } else if (!Number.isNaN(endMs) && nowMs <= endMs) {
    label = 'Ends in';
    valueText = formatRemaining(endMs - nowMs);
  } else if (normalized === 'in_progress') {
    label = 'In Progress';
    valueText = 'Active';
  } else {
    label = 'Window Elapsed';
  }

  const containerClass =
    variant === 'dark'
      ? 'inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs text-slate-200'
      : 'inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-700';

  const valueClass =
    variant === 'dark'
      ? 'font-mono font-semibold text-white tabular-nums'
      : 'font-mono font-semibold text-[#0F1B38] tabular-nums';

  return (
    <div className={containerClass}>
      <Clock className="h-3.5 w-3.5 shrink-0 opacity-80" aria-hidden="true" />
      <span className="whitespace-nowrap">{label}</span>
      {valueText ? <span className={valueClass}>{valueText}</span> : null}
    </div>
  );
}
