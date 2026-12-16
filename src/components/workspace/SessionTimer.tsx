import { Pause, Play, RotateCcw } from 'lucide-react';
import { useSessionTimer } from '../../hooks/useSessionTimer';
import { formatDurationSeconds } from '../../lib/utils';

export function SessionTimer() {
  const { elapsedSeconds, isRunning, toggle, reset } = useSessionTimer(0);

  return (
    <div className="flex items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5">
      <span className="text-xs text-slate-300 whitespace-nowrap">Session Timer</span>
      <span className="font-mono text-sm font-semibold text-white tabular-nums">
        {formatDurationSeconds(elapsedSeconds)}
      </span>
      <button
        type="button"
        onClick={toggle}
        aria-label={isRunning ? 'Pause session timer' : 'Resume session timer'}
        className="inline-flex h-7 w-7 items-center justify-center rounded text-slate-200 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 cursor-pointer"
      >
        {isRunning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
      </button>
      <button
        type="button"
        onClick={reset}
        aria-label="Reset session timer"
        className="inline-flex h-7 w-7 items-center justify-center rounded text-slate-200 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 cursor-pointer"
      >
        <RotateCcw className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
