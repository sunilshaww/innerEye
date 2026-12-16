import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import api, { errMsg } from '../api';
import Layout from '../Layout';
import CalendarHeatmap from '../components/CalendarHeatmap';
import { fmtHours, fmtTime, LossOfPayBadge, StatusBadge } from '../utils';

const IST_MS = 330 * 60000;
// ISO (UTC) -> value for <input type="datetime-local"> in IST
const toLocalInput = (iso) => (iso ? new Date(new Date(iso).getTime() + IST_MS).toISOString().slice(0, 16) : '');
// datetime-local value (interpreted as IST) -> ISO string with offset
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
    <div className="fixed inset-0 bg-black/40 grid place-items-center px-4 z-10">
      <form onSubmit={save} className="bg-white rounded-xl p-6 w-full max-w-md space-y-3">
        <h3 className="font-semibold">Correct attendance · {record.work_date}</h3>
        <p className="text-xs text-slate-500">Times are in IST. Leave deductions are recalculated automatically.</p>
        {error && <p className="text-sm text-red-600 bg-red-50 p-2 rounded">{error}</p>}
        <label className="block text-sm">Check-in
          <input type="datetime-local" required value={f.checkIn} onChange={(e) => setF({ ...f, checkIn: e.target.value })}
            className="mt-1 w-full border rounded-md px-3 py-2" /></label>
        <label className="block text-sm">Check-out (leave empty if still working)
          <input type="datetime-local" value={f.checkOut} onChange={(e) => setF({ ...f, checkOut: e.target.value })}
            className="mt-1 w-full border rounded-md px-3 py-2" /></label>
        <label className="block text-sm">Reason (required, kept for audit)
          <textarea required minLength={5} maxLength={300} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })}
            className="mt-1 w-full border rounded-md px-3 py-2" rows={2} /></label>
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-md border">Cancel</button>
          <button disabled={busy} className="px-4 py-2 rounded-md bg-indigo-600 text-white disabled:opacity-60">
            {busy ? 'Saving…' : 'Save correction'}
          </button>
        </div>
      </form>
    </div>
  );
}

export default function EmployeeDetail() {
  const { id } = useParams();
  const [month, setMonth] = useState(new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }).slice(0, 7));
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
      <Link to="/hr" className="text-sm text-indigo-600">← Back to HR dashboard</Link>
      {error && <p className="mt-3 text-sm text-red-600 bg-red-50 p-2 rounded">{error}</p>}
      {emp && (
        <>
          <div className="bg-white border rounded-xl p-5 mt-3 flex flex-wrap justify-between gap-4">
            <div>
              <div className="text-xl font-semibold">{emp.name}</div>
              <div className="text-sm text-slate-500">{emp.emp_code} · {emp.designation || '—'} · {emp.department || '—'}</div>
              <div className="text-sm text-slate-500">{emp.email}</div>
            </div>
            <div className="text-right">
              <div className="text-sm text-slate-500">Leave balance</div>
              <div className="text-3xl font-semibold">{emp.leave_balance}</div>
              <LossOfPayBadge balance={emp.leave_balance} />
            </div>
          </div>

          <div className="flex items-center gap-3 mt-5">
            <label className="text-sm text-slate-500">Month</label>
            <input type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)}
              className="border rounded-md px-2 py-1 text-sm bg-white" />
          </div>

          <div className="grid md:grid-cols-3 gap-6 mt-4">
            <section className="bg-white border rounded-xl p-4">
              <h2 className="font-semibold mb-3">Calendar</h2>
              <CalendarHeatmap month={month} records={data.attendance} />
            </section>
            <section className="md:col-span-2 bg-white border rounded-xl overflow-x-auto">
              <h2 className="font-semibold p-4 border-b">Daily records</h2>
              <table className="w-full text-sm">
                <thead className="text-left text-slate-500"><tr>
                  {['Date', 'In', 'Out', 'Hours', 'Status', 'Note', ''].map((h) => <th key={h} className="px-4 py-2">{h}</th>)}
                </tr></thead>
                <tbody>
                  {data.attendance.map((r) => (
                    <tr key={r.id} className="border-t">
                      <td className="px-4 py-2">{r.work_date}</td>
                      <td className="px-4 py-2">{fmtTime(r.check_in)} {r.is_late && <span className="text-amber-600 text-xs">late</span>}</td>
                      <td className="px-4 py-2">{fmtTime(r.check_out)}</td>
                      <td className="px-4 py-2">{fmtHours(r.worked_minutes)}</td>
                      <td className="px-4 py-2"><StatusBadge status={r.status} /></td>
                      <td className="px-4 py-2 text-slate-500 max-w-[180px] truncate" title={r.note || ''}>{r.note || ''}</td>
                      <td className="px-4 py-2"><button onClick={() => setEditing(r)} className="text-indigo-600 hover:underline">Edit</button></td>
                    </tr>
                  ))}
                  {!data.attendance.length && <tr><td colSpan="7" className="px-4 py-6 text-center text-slate-400">No records this month</td></tr>}
                </tbody>
              </table>
            </section>
          </div>

          <section className="bg-white border rounded-xl mt-6">
            <h2 className="font-semibold p-4 border-b">Leave deductions this month</h2>
            <ul className="text-sm divide-y">
              {data.deductions.map((d, i) => (
                <li key={i} className="px-4 py-2 flex justify-between"><span>{d.date} · {d.reason.replace('_', ' ')}</span><b>−{d.days}</b></li>
              ))}
              {!data.deductions.length && <li className="px-4 py-6 text-center text-slate-400">No deductions</li>}
            </ul>
          </section>
        </>
      )}
      {editing && <CorrectionModal record={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />}
    </Layout>
  );
}
