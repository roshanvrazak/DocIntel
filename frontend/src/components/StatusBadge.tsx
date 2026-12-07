import { describeStatus } from '../lib/status';

interface StatusBadgeProps {
  status: string;
  progress?: number;
  detail?: string;
}

const TONES = {
  queued: 'bg-slate-100 text-slate-600',
  working: 'bg-brand-50 text-brand-700',
  ready: 'bg-emerald-50 text-emerald-700',
  error: 'bg-rose-50 text-rose-700',
} as const;

export function StatusBadge({ status, progress, detail }: StatusBadgeProps) {
  const view = describeStatus(status, progress);
  const label = detail && view.tone === 'error' ? detail : view.label;

  return (
    <div className="flex items-center gap-2" title={detail ?? view.detail}>
      <span data-testid="file-status-badge" className={`rounded-full px-2 py-0.5 text-xs font-semibold ${TONES[view.tone]}`}>
        {label}
        {view.detail && view.tone !== 'error' ? ` ${view.detail}` : ''}
      </span>
      {view.tone === 'working' && typeof view.progress === 'number' && (
        <div className="h-1 w-14 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
          <div className="h-full rounded-full bg-brand-500 transition-all" style={{ width: `${view.progress}%` }} />
        </div>
      )}
    </div>
  );
}
