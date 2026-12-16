import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import api, { errMsg } from '../api';
import Layout from '../Layout';
import { useTheme } from '../ThemeContext';
import { fmtTime, istDaysAgo, istToday, LossOfPayBadge, StatusBadge } from '../utils';

const Card = ({ label, value }) => (
  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
    <div className="text-xs font-medium text-slate-600 dark:text-slate-300">{label}</div>
    <div className="text-2xl font-semibold text-slate-900 dark:text-white mt-1">{value}</div>
  </div>
);

export default function HRDashboard() {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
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

  const axisTickColor = isDark ? '#cbd5e1' : '#475569';

  return (
    <Layout title="HR Dashboard">
      {error && (
        <p className="mb-4 text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 px-3 py-2 rounded-lg">
          {error}
        </p>
      )}
      {sum && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            <Card label="Total employees" value={sum.totalEmployees} />
            <Card label="Checked in today" value={sum.checkedIn} />
            <Card label="Not in yet" value={sum.notCheckedIn} />
            <Card label="Late today" value={sum.lateToday} />
            <Card label="On leave" value={sum.onLeave} />
          </div>
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 mt-6">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <h2 className="font-semibold text-slate-900 dark:text-white">Attendance trend (last {chartDays} days)</h2>
              <div className="flex gap-1.5">
                {[7, 30].map((d) => (
                  <button
                    key={d}
                    onClick={() => setChartDays(d)}
                    className={`px-3 py-1 rounded-lg text-xs font-medium border transition ${
                      chartDays === d
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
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
                  <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#1e293b' : '#e2e8f0'} />
                  <XAxis dataKey="date" tickFormatter={(d) => d.slice(5)} stroke={axisTickColor} tick={{ fill: axisTickColor, fontSize: 12 }} />
                  <YAxis allowDecimals={false} stroke={axisTickColor} tick={{ fill: axisTickColor, fontSize: 12 }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: isDark ? '#0f172a' : '#ffffff',
                      borderColor: isDark ? '#334155' : '#cbd5e1',
                      borderRadius: '0.75rem',
                      color: isDark ? '#f8fafc' : '#0f172a',
                    }}
                    labelStyle={{ color: isDark ? '#f8fafc' : '#0f172a', fontWeight: 600 }}
                  />
                  <Legend wrapperStyle={{ color: axisTickColor, fontSize: '12px' }} />
                  <Bar dataKey="present" name="Present" fill="#16a34a" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="late" name="Late" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>
        </>
      )}

      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl mt-6 overflow-x-auto">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap gap-3 items-center justify-between">
          <div>
            <h2 className="font-semibold text-slate-900 dark:text-white">Employees</h2>
            <p className="text-xs text-slate-600 dark:text-slate-300">Click an employee name to inspect or correct attendance</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search name, code, email"
              className="border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-lg px-3 py-1.5 text-sm w-56"
            />
            <select
              value={dept}
              onChange={(e) => setDept(e.target.value)}
              aria-label="Filter by department"
              className="border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            >
              <option value="">All departments</option>
              {departments.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by today status"
              className="border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            >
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
          <thead className="text-left text-xs uppercase tracking-wide text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40">
            <tr>
              {['Code', 'Name', 'Department', 'Today', 'In', 'Out', 'Leave bal.'].map((h) => (
                <th key={h} className="px-4 py-2.5 font-semibold">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="text-slate-800 dark:text-slate-100">
            {visibleEmps.map((e) => (
              <tr key={e.id} className="border-t border-slate-100 dark:border-slate-800/80 hover:bg-slate-50 dark:hover:bg-slate-800/40">
                <td className="px-4 py-2.5 font-mono text-xs text-slate-600 dark:text-slate-300">{e.emp_code}</td>
                <td className="px-4 py-2.5">
                  <Link to={`/hr/employees/${e.id}`} className="text-indigo-600 dark:text-indigo-400 font-medium hover:underline">
                    {e.name}
                  </Link>
                </td>
                <td className="px-4 py-2.5">{e.department || '—'}</td>
                <td className="px-4 py-2.5"><StatusBadge status={e.today_status} /></td>
                <td className="px-4 py-2.5 whitespace-nowrap">
                  {fmtTime(e.check_in)} {e.is_late && <span className="text-amber-600 dark:text-amber-400 text-xs">(late)</span>}
                </td>
                <td className="px-4 py-2.5 whitespace-nowrap">{fmtTime(e.check_out)}</td>
                <td className="px-4 py-2.5 whitespace-nowrap font-medium">
                  {e.leave_balance}
                  <LossOfPayBadge balance={e.leave_balance} />
                </td>
              </tr>
            ))}
            {!visibleEmps.length && (
              <tr><td colSpan="7" className="px-4 py-8 text-center text-slate-500 dark:text-slate-400">No employees found</td></tr>
            )}
          </tbody>
        </table>
      </section>

      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl mt-6 p-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-semibold text-sm text-slate-900 dark:text-white">Export attendance report</h2>
          <p className="text-xs text-slate-600 dark:text-slate-300">Download summary CSV across any date range</p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="text-xs font-medium text-slate-600 dark:text-slate-300 block mb-1">From</label>
            <input
              type="date"
              value={range.from}
              onChange={(e) => setRange({ ...range, from: e.target.value })}
              className="border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-lg px-2.5 py-1.5 text-sm"
            />
          </div>
          <div>
            <label className="text-xs font-medium text-slate-600 dark:text-slate-300 block mb-1">To</label>
            <input
              type="date"
              value={range.to}
              onChange={(e) => setRange({ ...range, to: e.target.value })}
              className="border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-lg px-2.5 py-1.5 text-sm"
            />
          </div>
          <button
            onClick={downloadCsv}
            className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 transition"
          >
            Download CSV report
          </button>
        </div>
      </section>
    </Layout>
  );
}
