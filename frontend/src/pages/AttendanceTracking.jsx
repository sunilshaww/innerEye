import { useCallback, useEffect, useMemo, useState } from 'react';
import api, { errMsg } from '../api';
import Layout from '../Layout';
import { fmtHours, fmtTime, istToday, REASON_LABELS, StatusBadge } from '../utils';

export default function AttendanceTracking() {
  const [month, setMonth] = useState(istToday().slice(0, 7));
  const [records, setRecords] = useState([]);
  const [holidays, setHolidays] = useState([]);
  const [filter, setFilter] = useState('ALL');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [d, h] = await Promise.all([
        api.get('/dashboard/employee', { params: { month } }),
        api.get('/attendance/my', { params: { month } }),
      ]);
      setHolidays(d.data.holidays || []);
      setRecords(h.data);
      setError('');
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setLoading(false);
    }
  }, [month]);

  useEffect(() => { load(); }, [load]);

  const rows = useMemo(() => {
    const [y, m] = month.split('-').map(Number);
    const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const byDate = Object.fromEntries(records.map((r) => [r.work_date, r]));
    const holByDate = Object.fromEntries(holidays.map((h) => [h.date, h.name]));
    const todayStr = istToday();

    const list = [];
    for (let d = daysInMonth; d >= 1; d--) {
      const date = `${month}-${String(d).padStart(2, '0')}`;
      if (date > todayStr) continue;
      const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
      const weekend = dow === 0 || dow === 6;
      const rec = byDate[date];
      const hol = holByDate[date];

      const status = rec?.status || (hol ? 'HOLIDAY' : weekend ? 'WEEKEND' : null);
      let reasons = (rec?.deduction_reasons || []).map((entry) => {
        const [reason, days] = entry.split(':');
        return `${REASON_LABELS[reason] || reason} (−${days})`;
      });
      if (!reasons.length && hol) reasons = [`Holiday: ${hol}`];
      if (!reasons.length && weekend) reasons = ['Non-working weekend'];
      if (rec?.note) reasons.push(`Note: ${rec.note}`);

      list.push({
        date,
        dayName: new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-IN', { weekday: 'short', timeZone: 'UTC' }),
        status,
        isLate: Boolean(rec?.is_late),
        checkIn: rec?.check_in || null,
        checkOut: rec?.check_out || null,
        workedMinutes: rec?.worked_minutes || 0,
        deductedDays: rec?.deducted_days || 0,
        reasons,
      });
    }
    return list;
  }, [month, records, holidays]);

  const filtered = useMemo(() => {
    if (filter === 'ALL') return rows;
    if (filter === 'DEDUCTIONS') return rows.filter((r) => r.deductedDays > 0);
    if (filter === 'LATE') return rows.filter((r) => r.isLate);
    if (filter === 'ISSUES') return rows.filter((r) => r.status === 'ABSENT' || r.status === 'HALF_DAY');
    return rows.filter((r) => r.status === filter);
  }, [rows, filter]);

  return (
    <Layout title="Attendance Status Tracking">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div className="flex items-center gap-2.5">
          <label className="text-xs font-medium text-slate-600 dark:text-slate-300">Month</label>
          <input
            type="month"
            value={month}
            onChange={(e) => e.target.value && setMonth(e.target.value)}
            className="border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {[
            ['ALL', 'All days'],
            ['DEDUCTIONS', 'With deductions'],
            ['LATE', 'Late marks'],
            ['PRESENT', 'Present'],
            ['ISSUES', 'Absent / Half day'],
            ['HOLIDAY', 'Holidays'],
          ].map(([k, label]) => (
            <button
              key={k}
              onClick={() => setFilter(k)}
              className={`px-3 py-1.5 rounded-full text-xs font-medium border transition ${
                filter === k
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <p className="mb-4 text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 px-3 py-2 rounded-lg">
          {error}
        </p>
      )}

      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-xs uppercase tracking-wide text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40">
            <tr>
              {['Date', 'Day', 'Check-in', 'Check-out', 'Worked', 'Status', 'Deduction', 'Reason / Audit Note'].map((h) => (
                <th key={h} className="px-4 py-3 font-semibold">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="text-slate-800 dark:text-slate-100">
            {loading && (
              <tr><td colSpan="8" className="px-4 py-8 text-center text-slate-500 dark:text-slate-400">Loading…</td></tr>
            )}
            {!loading && filtered.map((r) => (
              <tr key={r.date} className="border-t border-slate-100 dark:border-slate-800/80 hover:bg-slate-50 dark:hover:bg-slate-800/40">
                <td className="px-4 py-2.5 font-medium whitespace-nowrap">{r.date}</td>
                <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">{r.dayName}</td>
                <td className="px-4 py-2.5 whitespace-nowrap">
                  {fmtTime(r.checkIn)} {r.isLate && <span className="text-amber-600 dark:text-amber-400 text-xs">(late)</span>}
                </td>
                <td className="px-4 py-2.5 whitespace-nowrap">{fmtTime(r.checkOut)}</td>
                <td className="px-4 py-2.5 whitespace-nowrap tabular-nums">{r.workedMinutes ? fmtHours(r.workedMinutes) : '—'}</td>
                <td className="px-4 py-2.5"><StatusBadge status={r.status} /></td>
                <td className="px-4 py-2.5 font-semibold text-red-600 dark:text-red-400">{r.deductedDays > 0 ? `−${r.deductedDays}` : '—'}</td>
                <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300 text-xs">{r.reasons.length ? r.reasons.join(' · ') : 'No deduction'}</td>
              </tr>
            ))}
            {!loading && !filtered.length && (
              <tr><td colSpan="8" className="px-4 py-8 text-center text-slate-500 dark:text-slate-400">No days matching filter</td></tr>
            )}
          </tbody>
        </table>
      </section>
    </Layout>
  );
}
