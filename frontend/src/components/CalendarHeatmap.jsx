const COLORS = {
  PRESENT: 'bg-green-500 text-white',
  HALF_DAY: 'bg-amber-400 text-white',
  ABSENT: 'bg-red-500 text-white',
  ON_LEAVE: 'bg-blue-500 text-white',
  IN_PROGRESS: 'bg-slate-400 text-white dark:bg-slate-600',
};

export default function CalendarHeatmap({ month, records, holidays = [] }) {
  const [y, m] = month.split('-').map(Number);
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const offset = new Date(Date.UTC(y, m - 1, 1)).getUTCDay(); // 0 = Sunday
  const byDate = Object.fromEntries(records.map((r) => [r.work_date, r]));
  const holByDate = Object.fromEntries(holidays.map((h) => [h.date, h.name]));

  const cells = [];
  for (let i = 0; i < offset; i++) cells.push(<div key={`e${i}`} />);
  for (let d = 1; d <= daysInMonth; d++) {
    const date = `${month}-${String(d).padStart(2, '0')}`;
    const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    const rec = byDate[date];
    const hol = holByDate[date];
    const weekend = dow === 0 || dow === 6;
    const cls = rec
      ? COLORS[rec.status]
      : hol
        ? 'bg-purple-500 text-white'
        : weekend
          ? 'bg-slate-100 text-slate-400 dark:bg-slate-800/70 dark:text-slate-500'
          : 'bg-slate-50 border border-slate-200 text-slate-600 dark:bg-slate-800/30 dark:border-slate-700/70 dark:text-slate-300';
    const title = rec
      ? `${date}: ${rec.status.replace('_', ' ')}${rec.is_late ? ' (late)' : ''}`
      : hol
        ? `${date}: Holiday (${hol})`
        : weekend
          ? `${date}: Weekend`
          : date;
    cells.push(
      <div
        key={date}
        title={title}
        className={`relative aspect-square rounded-lg grid place-items-center text-xs font-medium ${cls}`}
      >
        {d}
        {rec?.is_late && <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-white ring-1 ring-amber-600" />}
      </div>
    );
  }

  return (
    <div>
      <div className="grid grid-cols-7 gap-1.5 text-center text-xs font-medium text-slate-400 dark:text-slate-500 mb-2">
        {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => <div key={i}>{d}</div>)}
      </div>
      <div className="grid grid-cols-7 gap-1.5">{cells}</div>
      <div className="flex flex-wrap gap-x-3 gap-y-1.5 mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
        {[['Present', 'bg-green-500'], ['Half day', 'bg-amber-400'], ['Absent', 'bg-red-500'], ['Leave', 'bg-blue-500'], ['Holiday', 'bg-purple-500']].map(([l, c]) => (
          <span key={l} className="flex items-center gap-1.5"><i className={`w-2.5 h-2.5 rounded-sm ${c}`} />{l}</span>
        ))}
        <span className="flex items-center gap-1.5"><i className="w-2 h-2 rounded-full bg-white ring-1 ring-amber-600" />Late</span>
      </div>
    </div>
  );
}
