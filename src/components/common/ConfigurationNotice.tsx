import { AlertCircle } from 'lucide-react';
import { cn } from '../../lib/utils';

interface ConfigurationNoticeProps {
  title: string;
  description: string;
  className?: string;
}

export function ConfigurationNotice({ title, description, className }: ConfigurationNoticeProps) {
  return (
    <div
      role="status"
      className={cn(
        'flex items-start gap-3 rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-3 text-sm text-slate-800',
        className
      )}
    >
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" aria-hidden="true" />
      <div>
        <p className="font-medium text-slate-900">{title}</p>
        <p className="mt-0.5 text-xs text-slate-600 leading-relaxed">{description}</p>
      </div>
    </div>
  );
}
