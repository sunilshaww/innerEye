import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api, { errMsg } from '../api';
import { useAuth } from '../AuthContext';
import { ThemeToggle } from '../ThemeContext';

export default function Login() {
  const [f, setF] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const { saveSession } = useAuth();
  const nav = useNavigate();

  const submit = async (e) => {
    e.preventDefault();
    setError(''); setBusy(true);
    try {
      const { data } = await api.post('/auth/login', f);
      saveSession(data);
      nav(data.user.role === 'HR' ? '/hr' : '/dashboard');
    } catch (err) { setError(errMsg(err)); }
    finally { setBusy(false); }
  };

  const fillDemo = (email, password) => setF({ email, password });

  return (
    <div className="min-h-screen flex flex-col justify-center items-center px-4 py-10 relative">
      <div className="absolute top-4 right-4"><ThemeToggle /></div>
      <form
        onSubmit={submit}
        className="w-full max-w-sm bg-white dark:bg-slate-900 p-7 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 space-y-4"
      >
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-indigo-600 text-white grid place-items-center text-sm font-bold">IE</span>
          <div>
            <h1 className="text-lg font-semibold text-slate-900 dark:text-white leading-tight">Sign in</h1>
            <p className="text-xs text-slate-600 dark:text-slate-300">InnerEye Attendance Portal</p>
          </div>
        </div>

        {error && (
          <p className="text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 px-3 py-2 rounded-lg">
            {error}
          </p>
        )}

        <label className="block text-sm">
          <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Email</span>
          <input
            className="mt-1 w-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            type="email"
            placeholder="you@company.com"
            required
            value={f.email}
            onChange={(e) => setF({ ...f, email: e.target.value })}
          />
        </label>

        <label className="block text-sm">
          <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Password</span>
          <input
            className="mt-1 w-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            type="password"
            placeholder="••••••••"
            required
            value={f.password}
            onChange={(e) => setF({ ...f, password: e.target.value })}
          />
        </label>

        <button
          disabled={busy}
          className="w-full bg-indigo-600 text-white py-2.5 rounded-lg text-sm font-medium hover:bg-indigo-700 disabled:opacity-60 transition"
        >
          {busy ? 'Signing in…' : 'Sign in'}
        </button>

        <div className="pt-3 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 space-y-2">
          <div className="font-medium text-slate-700 dark:text-slate-200">Quick demo logins:</div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => fillDemo('employee1@company.com', 'Emp@12345')}
              className="flex-1 py-1.5 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 font-medium hover:bg-slate-100 dark:hover:bg-slate-700 transition"
            >
              Employee demo
            </button>
            <button
              type="button"
              onClick={() => fillDemo('hr@company.com', 'Hr@12345')}
              className="flex-1 py-1.5 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 font-medium hover:bg-slate-100 dark:hover:bg-slate-700 transition"
            >
              HR demo
            </button>
          </div>
        </div>

        <p className="text-sm text-center text-slate-600 dark:text-slate-300">
          New employee? <Link to="/register" className="text-indigo-600 dark:text-indigo-400 font-medium hover:underline">Register</Link>
        </p>
      </form>
    </div>
  );
}
