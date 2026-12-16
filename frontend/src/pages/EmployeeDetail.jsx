import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import api, { errMsg } from '../api';
import Layout from '../Layout';
import CalendarHeatmap from '../components/CalendarHeatmap';
import { fmtHours, fmtTime, istToday, LossOfPayBadge, StatusBadge } from '../utils';

const IST_MS = 330 * 60000;
const toLocalInput = (iso) => (iso ? new Date(new Date(iso).getTime() + IST_MS).toISOString().slice(0, 16) : '');
const fromLocalInput = (v) => (v ? `${v}:00+05:30` : null);

function CorrectionModal({ record, onClose, onSaved }) {
  const [f, setF] = useState({
    checkIn: toLocalInput(record.check_in) || `${record.work_date}T09:30`,
    checkOut: toLocalInput(record.check_out),
    note: '',
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const save = async (e) => {
    e.preventDefault();
    setError(''); setBusy(true);
    try {
      await api.patch(`/hr/attendance/${record.id}`, {
        checkIn: fromLocalInput(f.checkIn),
        checkOut: fromLocalInput(f.checkOut),
        note: f.note,
      });
      onSaved();
    } catch (err) {
      const d = err.response?.data?.details;
      setError(d?.length ? d.map((x) => `${x.field}: ${x.message}`).join(', ') : errMsg(err));
    } finally { setBusy(false); }
  };

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm grid place-items-center px-4 z-30">
      <form
        onSubmit={save}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 w-full max-w-md space-y-3.5 shadow-xl"
      >
        <h3 className="font-semibold text-base text-slate-900 dark:text-white">Correct attendance · {record.work_date}</h3>
        <p className="text-xs text-slate-600 dark:text-slate-300">Times are in IST. Leave deductions are recalculated automatically.</p>
        {error && (
          <p className="text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 px-3 py-2 rounded-lg">
            {error}
          </p>
        )}
        <label className="block text-sm">
          <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Check-in</span>
          <input
            type="datetime-local"
            required
            value={f.checkIn}
            onChange={(e) => setF({ ...f, checkIn: e.target.value })}
            className="mt-1 w-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-lg px-3 py-2"
          />
        </label>
        <label className="block text-sm">
          <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Check-out (leave empty if still working)</span>
          <input
            type="datetime-local"
            value={f.checkOut}
            onChange={(e) => setF({ ...f, checkOut: e.target.value })}
            className="mt-1 w-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-lg px-3 py-2"
          />
        </label>
        <label className="block text-sm">
          <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Reason (required, kept for audit)</span>
          <textarea
            required
            minLength={5}
            maxLength={300}
            value={f.note}
            onChange={(e) => setF({ ...f, note: e.target.value })}
            className="mt-1 w-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-lg px-3 py-2"
            rows={2}
          />
        </label>
        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-sm hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            disabled={busy}
            className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 disabled:opacity-60"
          >
            {busy ? 'Saving…' : 'Save correction'}
          </button>
        </div>
      </form>
    </div>
  );
}

export default function EmployeeDetail() {
  const { id } = useParams();
  const [month, setMonth] = useState(istToday().slice(0, 7));
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(null);

  const load = useCallback(async () => {
    const [y, m] = month.split('-').map(Number);
    const from = `${month}-01`;
    const to = `${month}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, '0')}`;
    try {
      const r = await api.get(`/hr/employees/${id}/attendance`, { params: { from, to } });
      setData(r.data); setError('');
    } catch (e) { setError(errMsg(e)); }
  }, [id, month]);
  useEffect(() => { load(); }, [load]);

  const emp = data?.employee;
  return (
    <Layout title="Employee Attendance">
      <Link to="/hr" className="text-sm font-medium text-indigo-600 dark:text-indigo-400 hover:underline">
        ← Back to HR dashboard
      </Link>
      {error && (
        <p className="mt-3 text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 px-3 py-2 rounded-lg">
          {error}
        </p>
      )}
      {emp && (
        <>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 mt-3 flex flex-wrap justify-between items-center gap-4">
            <div>
              <div className="text-xl font-semibold text-slate-900 dark:text-white">{emp.name}</div>
              <div className="text-sm text-slate-600 dark:text-slate-300">{emp.emp_code} · {emp.designation || '—'} · {emp.department || '—'}</div>
              <div className="text-sm text-slate-600 dark:text-slate-300">{emp.email}</div>
            </div>
            <div className="text-right">
              <div className="text-xs font-medium text-slate-600 dark:text-slate-300">Leave balance</div>
              <div className="text-3xl font-semibold text-slate-900 dark:text-white mt-0.5 flex items-center justify-end">
                {emp.leave_balance}
                <LossOfPayBadge balance={emp.leave_balance} />
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 mt-5">
            <label className="text-xs font-medium text-slate-600 dark:text-slate-300">Month</label>
            <input
              type="month"
              value={month}
              onChange={(e) => e.target.value && setMonth(e.target.value)}
              className="border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="grid md:grid-cols-3 gap-6 mt-4">
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
              <h2 className="font-semibold text-slate-900 dark:text-white mb-3">Calendar</h2>
              <CalendarHeatmap month={month} records={data.attendance} />
            </section>
            <section className="md:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-x-auto">
              <h2 className="font-semibold text-slate-900 dark:text-white p-4 border-b border-slate-200 dark:border-slate-800">Daily records</h2>
              <table className="w-full text-sm">
                <thead className="text-left text-xs uppercase tracking-wide text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40">
                  <tr>
                    {['Date', 'In', 'Out', 'Hours', 'Status', 'Note', ''].map((h) => (
                      <th key={h} className="px-4 py-2.5 font-semibold">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="text-slate-800 dark:text-slate-100">
                  {data.attendance.map((r) => (
                    <tr key={r.id} className="border-t border-slate-100 dark:border-slate-800/80 hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-2.5 font-medium whitespace-nowrap">{r.work_date}</td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        {fmtTime(r.check_in)} {r.is_late && <span className="text-amber-600 dark:text-amber-400 text-xs">late</span>}
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap">{fmtTime(r.check_out)}</td>
                      <td className="px-4 py-2.5 whitespace-nowrap tabular-nums">{fmtHours(r.worked_minutes)}</td>
                      <td className="px-4 py-2.5"><StatusBadge status={r.status} /></td>
                      <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300 max-w-[180px] truncate" title={r.note || ''}>{r.note || ''}</td>
                      <td className="px-4 py-2.5">
                        <button onClick={() => setEditing(r)} className="text-indigo-600 dark:text-indigo-400 font-medium hover:underline">
                          Edit
                        </button>
                      </td>
                    </tr>
                  ))}
                  {!data.attendance.length && (
                    <tr><td colSpan="7" className="px-4 py-8 text-center text-slate-500 dark:text-slate-400">No records this month</td></tr>
                  )}
                </tbody>
              </table>
            </section>
          </div>

          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl mt-6">
            <h2 className="font-semibold text-slate-900 dark:text-white p-4 border-b border-slate-200 dark:border-slate-800">Leave deductions this month</h2>
            <ul className="text-sm divide-y divide-slate-100 dark:divide-slate-800">
              {data.deductions.map((d, i) => (
                <li key={i} className="px-4 py-2.5 flex justify-between items-center text-slate-800 dark:text-slate-100">
                  <span>
                    <span className="font-medium">{d.date}</span>
                    <span className="text-slate-600 dark:text-slate-300"> · {d.reason.replace('_', ' ')}</span>
                  </span>
                  <b className="text-red-600 dark:text-red-400">−{d.days}</b>
                </li>
              ))}
              {!data.deductions.length && (
                <li className="px-4 py-6 text-center text-slate-500 dark:text-slate-400">No deductions</li>
              )}
            </ul>
          </section>
        </>
      )}
      {editing && <CorrectionModal record={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />}
    </Layout>
  );
}
