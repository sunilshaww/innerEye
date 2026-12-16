export const fmtTime = (iso) =>
  iso ? new Date(iso).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' }) : '—';

export const fmtHours = (min = 0) => `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, '0')}m`;

export const istToday = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

export const istDaysAgo = (days) =>
  new Date(Date.now() - days * 864e5).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

export const STATUS_STYLE = {
  PRESENT: 'bg-green-100 text-green-700 dark:bg-green-950/70 dark:text-green-300',
  HALF_DAY: 'bg-amber-100 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300',
  ABSENT: 'bg-red-100 text-red-700 dark:bg-red-950/70 dark:text-red-300',
  ON_LEAVE: 'bg-blue-100 text-blue-700 dark:bg-blue-950/70 dark:text-blue-300',
  IN_PROGRESS: 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  WEEKEND: 'bg-slate-100 text-slate-500 dark:bg-slate-800/70 dark:text-slate-400',
  HOLIDAY: 'bg-purple-100 text-purple-700 dark:bg-purple-950/70 dark:text-purple-300',
};

export const REASON_LABELS = {
  ABSENT: 'Absent (< 4h or no check-in)',
  HALF_DAY: 'Half Day (4h–8h worked)',
  LATE_MARKS: '3rd Late Mark in Month',
  MANUAL: 'Manual Adjustment',
};

export function StatusBadge({ status }) {
  if (!status) return <span className="text-slate-400 dark:text-slate-500">—</span>;
  return (
    <span className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-medium whitespace-nowrap ${STATUS_STYLE[status] || ''}`}>
      {status.replace('_', ' ')}
    </span>
  );
}

export function LossOfPayBadge({ balance }) {
  if (Number(balance) >= 0) return null;
  return (
    <span className="ml-1.5 inline-block px-2 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-700 dark:bg-red-950/70 dark:text-red-300">
      Loss of Pay
    </span>
  );
}
