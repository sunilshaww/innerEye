import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { errMsg } from '../api';
import Layout from '../Layout';
import CalendarHeatmap from '../components/CalendarHeatmap';
import { fmtHours, fmtTime, istToday, LossOfPayBadge, StatusBadge } from '../utils';

function Clock() {
  const [now, setNow] = useState(new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(t); }, []);
  return (
    <div>
      <div className="text-4xl font-semibold tabular-nums">
        {now.toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata' })}
      </div>
      <div className="text-slate-500">
        {now.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
      </div>
    </div>
  );
}

const Stat = ({ label, value, extra }) => (
  <div className="bg-white border rounded-xl p-4">
    <div className="text-sm text-slate-500">{label}</div>
    <div className="text-2xl font-semibold mt-1 flex items-center flex-wrap">{value}{extra}</div>
  </div>
);

export default function EmployeeDashboard() {
  const [dash, setDash] = useState(null);
  const [history, setHistory] = useState([]);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [msg, setMsg] = useState({ type: '', text: '' });
  const [busy, setBusy] = useState(false);
  const [month, setMonth] = useState(istToday().slice(0, 7));

  const load = useCallback(async () => {
    const params = { month };
    const [d, h] = await Promise.all([api.get('/dashboard/employee', { params }), api.get('/attendance/my', { params })]);
    setDash(d.data); setHistory(h.data);
  }, [month]);
  useEffect(() => { load().catch((e) => setMsg({ type: 'error', text: errMsg(e) })); }, [load]);

  const act = async (path) => {
    setBusy(true); setMsg({ type: '', text: '' });
    try {
      const { data } = await api.post(path);
      if (path.includes('check-in')) {
        const lateNote = data.lateDeduction ? ` (${data.lateDeduction} leave day deducted for 3rd late mark)` : '';
        setMsg({ type: 'ok', text: data.isLate ? `Checked in (late mark recorded)${lateNote}.` : 'Checked in. Have a great day!' });
      } else {
        const d = data.leaveDeducted ? ` · ${data.leaveDeducted} leave day(s) deducted` : '';
        setMsg({ type: 'ok', text: `Checked out. Worked ${fmtHours(data.workedMinutes)} (${data.status.replace('_', ' ')})${d}` });
      }
      await load();
    } catch (e) { setMsg({ type: 'error', text: errMsg(e) }); }
    finally { setBusy(false); }
  };

  const filteredHistory = useMemo(() => {
    if (statusFilter === 'ALL') return history;
    if (statusFilter === 'LATE') return history.filter((r) => r.is_late);
    return history.filter((r) => r.status === statusFilter);
  }, [history, statusFilter]);

  if (!dash) return <Layout title="My Dashboard"><p className="text-slate-500">Loading…</p></Layout>;
  const t = dash.today;
  const canIn = !t;
  const canOut = t && t.check_in && !t.check_out;

  return (
    <Layout title="My Dashboard">
      <div className="bg-white border rounded-xl p-6 flex flex-wrap items-center justify-between gap-6">
        <Clock />
        <div className="text-sm space-y-1">
          <div>Check-in: <b>{fmtTime(t?.check_in)}</b> {t?.is_late && <span className="text-amber-600">(late)</span>}</div>
          <div>Check-out: <b>{fmtTime(t?.check_out)}</b></div>
          <div>Status: <StatusBadge status={t?.status} /></div>
        </div>
        <div className="flex gap-3">
          <button onClick={() => act('/attendance/check-in')} disabled={!canIn || busy}
            className="px-5 py-2.5 rounded-lg bg-green-600 text-white disabled:opacity-40 hover:bg-green-700">Check In</button>
          <button onClick={() => act('/attendance/check-out')} disabled={!canOut || busy}
            className="px-5 py-2.5 rounded-lg bg-red-600 text-white disabled:opacity-40 hover:bg-red-700">Check Out</button>
        </div>
      </div>

      {msg.text && (
        <p className={`mt-3 text-sm p-2 rounded ${msg.type === 'ok' ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-600'}`}>{msg.text}</p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 mt-6">
        <div className="flex items-center gap-3">
          <label className="text-sm text-slate-500">Month</label>
          <input type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)}
            className="border rounded-md px-2 py-1 text-sm bg-white" />
        </div>
        <Link to="/attendance" className="text-sm text-indigo-600 hover:underline">
          View daily status tracking & deduction reasons →
        </Link>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mt-4">
        <Stat label="Present days" value={dash.stats.present_days} />
        <Stat label="Half days" value={dash.stats.half_days} />
        <Stat label="Late marks" value={dash.stats.late_marks} />
        <Stat label="Hours this month" value={fmtHours(dash.stats.total_minutes)} />
        <Stat label="Leave balance" value={dash.leaveBalance} extra={<LossOfPayBadge balance={dash.leaveBalance} />} />
      </div>

      <div className="grid md:grid-cols-3 gap-6 mt-6">
        <section className="bg-white border rounded-xl p-4">
          <h2 className="font-semibold mb-3">Calendar</h2>
          <CalendarHeatmap month={dash.month} records={history} holidays={dash.holidays || []} />
        </section>
        <section className="md:col-span-2 bg-white border rounded-xl overflow-x-auto">
          <div className="p-4 border-b flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">Attendance history ({dash.month})</h2>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by status"
              className="border rounded-md px-2.5 py-1 text-sm bg-white"
            >
              <option value="ALL">All statuses</option>
              <option value="PRESENT">Present</option>
              <option value="HALF_DAY">Half Day</option>
              <option value="ABSENT">Absent</option>
              <option value="ON_LEAVE">On Leave</option>
              <option value="LATE">Late Check-In</option>
              <option value="IN_PROGRESS">In Progress</option>
            </select>
          </div>
          <table className="w-full text-sm">
            <thead className="text-left text-slate-500"><tr>
              {['Date', 'In', 'Out', 'Hours', 'Status', 'Deduction'].map((h) => <th key={h} className="px-4 py-2">{h}</th>)}
            </tr></thead>
            <tbody>
              {filteredHistory.map((r) => (
                <tr key={r.id} className="border-t">
                  <td className="px-4 py-2">{r.work_date}</td>
                  <td className="px-4 py-2">
                    {fmtTime(r.check_in)} {r.is_late && <span className="text-amber-600 text-xs">(late)</span>}
                  </td>
                  <td className="px-4 py-2">{fmtTime(r.check_out)}</td>
                  <td className="px-4 py-2">{fmtHours(r.worked_minutes)}</td>
                  <td className="px-4 py-2"><StatusBadge status={r.status} /></td>
                  <td className="px-4 py-2 text-xs text-slate-600">
                    {r.deducted_days > 0 ? `−${r.deducted_days} (${(r.deduction_reasons || []).map((x) => x.split(':')[0].replace('_', ' ')).join(', ')})` : '—'}
                  </td>
                </tr>
              ))}
              {!filteredHistory.length && <tr><td colSpan="6" className="px-4 py-6 text-center text-slate-400">No records matching filter</td></tr>}
            </tbody>
          </table>
        </section>

        <section className="md:col-span-3 bg-white border rounded-xl">
          <h2 className="font-semibold p-4 border-b">Leave deductions</h2>
          <ul className="text-sm divide-y">
            {dash.recentDeductions.map((d, i) => (
              <li key={i} className="px-4 py-2 flex justify-between">
                <span>{d.date} · {d.reason.replace('_', ' ')}</span><b>−{d.days}</b>
              </li>
            ))}
            {!dash.recentDeductions.length && <li className="px-4 py-6 text-center text-slate-400">No deductions</li>}
          </ul>
        </section>
      </div>
    </Layout>
  );
}
