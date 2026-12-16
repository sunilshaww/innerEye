import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import api, { errMsg } from '../api';
import Layout from '../Layout';
import { fmtTime, istDaysAgo, istToday, LossOfPayBadge, StatusBadge } from '../utils';

const Card = ({ label, value }) => (
  <div className="bg-white border rounded-xl p-4">
    <div className="text-sm text-slate-500">{label}</div>
    <div className="text-2xl font-semibold mt-1">{value}</div>
  </div>
);

export default function HRDashboard() {
  const [sum, setSum] = useState(null);
  const [chartDays, setChartDays] = useState(7);
  const [emps, setEmps] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [q, setQ] = useState('');
  const [dept, setDept] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [error, setError] = useState('');
  const [range, setRange] = useState({
    from: istDaysAgo(29),
    to: istToday(),
  });

  useEffect(() => {
    api.get('/hr/summary', { params: { days: chartDays } })
      .then((r) => setSum(r.data))
      .catch((e) => setError(errMsg(e)));
  }, [chartDays]);

  // debounce search + department filter
  useEffect(() => {
    const t = setTimeout(() => {
      api.get('/hr/employees', { params: { q, department: dept } })
        .then((r) => {
          setEmps(r.data);
          if (!q && !dept) {
            setDepartments(Array.from(new Set(r.data.map((e) => e.department).filter(Boolean))).sort());
          }
        })
        .catch((e) => setError(errMsg(e)));
    }, 250);
    return () => clearTimeout(t);
  }, [q, dept]);

  const visibleEmps = useMemo(() => {
    if (statusFilter === 'ALL') return emps;
    if (statusFilter === 'NOT_IN') return emps.filter((e) => !e.check_in && e.today_status !== 'ON_LEAVE');
    if (statusFilter === 'LATE') return emps.filter((e) => e.is_late);
    return emps.filter((e) => e.today_status === statusFilter);
  }, [emps, statusFilter]);

  const downloadCsv = async () => {
    try {
      const res = await api.get('/hr/report', { params: { ...range, format: 'csv' }, responseType: 'blob' });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url; a.download = `attendance_${range.from}_to_${range.to}.csv`; a.click();
      URL.revokeObjectURL(url);
    } catch (e) { setError('Could not download report'); }
  };

  return (
    <Layout title="HR Dashboard">
      {error && <p className="mb-4 text-sm text-red-600 bg-red-50 p-2 rounded">{error}</p>}
      {sum && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            <Card label="Total employees" value={sum.totalEmployees} />
            <Card label="Checked in today" value={sum.checkedIn} />
            <Card label="Not in yet" value={sum.notCheckedIn} />
            <Card label="Late today" value={sum.lateToday} />
            <Card label="On leave" value={sum.onLeave} />
          </div>
          <section className="bg-white border rounded-xl p-4 mt-6">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-semibold">Attendance trend (last {chartDays} days)</h2>
              <div className="flex gap-1.5">
                {[7, 30].map((d) => (
                  <button
                    key={d}
                    onClick={() => setChartDays(d)}
                    className={`px-3 py-1 rounded-md text-xs font-medium border ${
                      chartDays === d ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {d === 7 ? 'Weekly (7d)' : 'Monthly (30d)'}
                  </button>
                ))}
              </div>
            </div>
            <div style={{ width: '100%', height: 240 }}>
              <ResponsiveContainer>
                <BarChart data={sum.trend}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="date" tickFormatter={(d) => d.slice(5)} />
                  <YAxis allowDecimals={false} />
                  <Tooltip /><Legend />
                  <Bar dataKey="present" name="Present" fill="#16a34a" />
                  <Bar dataKey="late" name="Late" fill="#f59e0b" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>
        </>
      )}

      <section className="bg-white border rounded-xl mt-6 overflow-x-auto">
        <div className="p-4 border-b flex flex-wrap gap-3 items-center justify-between">
          <h2 className="font-semibold">Employees</h2>
          <div className="flex flex-wrap gap-2">
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, code, email"
              className="border rounded-md px-3 py-1.5 text-sm w-56" />
            <select value={dept} onChange={(e) => setDept(e.target.value)} aria-label="Filter by department"
              className="border rounded-md px-2.5 py-1.5 text-sm bg-white">
              <option value="">All departments</option>
              {departments.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Filter by today status"
              className="border rounded-md px-2.5 py-1.5 text-sm bg-white">
              <option value="ALL">All statuses</option>
              <option value="NOT_IN">Not in yet</option>
              <option value="IN_PROGRESS">In Progress</option>
              <option value="PRESENT">Present</option>
              <option value="HALF_DAY">Half Day</option>
              <option value="ABSENT">Absent</option>
              <option value="ON_LEAVE">On Leave</option>
              <option value="LATE">Late today</option>
            </select>
          </div>
        </div>
        <table className="w-full text-sm">
          <thead className="text-left text-slate-500"><tr>
            {['Code', 'Name', 'Department', 'Today', 'In', 'Out', 'Leave bal.'].map((h) => <th key={h} className="px-4 py-2">{h}</th>)}
          </tr></thead>
          <tbody>
            {visibleEmps.map((e) => (
              <tr key={e.id} className="border-t">
                <td className="px-4 py-2">{e.emp_code}</td>
                <td className="px-4 py-2"><Link to={`/hr/employees/${e.id}`} className="text-indigo-600 hover:underline">{e.name}</Link></td>
                <td className="px-4 py-2">{e.department || '—'}</td>
                <td className="px-4 py-2"><StatusBadge status={e.today_status} /></td>
                <td className="px-4 py-2">{fmtTime(e.check_in)} {e.is_late && <span className="text-amber-600 text-xs">(late)</span>}</td>
                <td className="px-4 py-2">{fmtTime(e.check_out)}</td>
                <td className="px-4 py-2">
                  {e.leave_balance}
                  <LossOfPayBadge balance={e.leave_balance} />
                </td>
              </tr>
            ))}
            {!visibleEmps.length && <tr><td colSpan="7" className="px-4 py-6 text-center text-slate-400">No employees found</td></tr>}
          </tbody>
        </table>
      </section>

      <section className="bg-white border rounded-xl mt-6 p-4 flex flex-wrap items-end gap-3">
        <div><label className="text-xs text-slate-500 block">From</label>
          <input type="date" value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} className="border rounded-md px-2 py-1.5" /></div>
        <div><label className="text-xs text-slate-500 block">To</label>
          <input type="date" value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} className="border rounded-md px-2 py-1.5" /></div>
        <button onClick={downloadCsv} className="px-4 py-2 rounded-md bg-indigo-600 text-white hover:bg-indigo-700">Download CSV report</button>
      </section>
    </Layout>
  );
}
