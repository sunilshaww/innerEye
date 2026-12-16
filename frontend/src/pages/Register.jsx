import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api, { errMsg } from '../api';
import { useAuth } from '../AuthContext';
import { ThemeToggle } from '../ThemeContext';

const FIELDS = [
  ['name', 'Full name', 'text', 'Aarav Sharma', true],
  ['email', 'Email', 'email', 'you@company.com', true],
  ['password', 'Password', 'password', '8+ chars, 1 uppercase, 1 number', true],
  ['department', 'Department (optional)', 'text', 'Engineering', false],
  ['designation', 'Designation (optional)', 'text', 'Software Engineer', false],
];

export default function Register() {
  const [f, setF] = useState({ name: '', email: '', password: '', department: '', designation: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const { saveSession } = useAuth();
  const nav = useNavigate();
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setError(''); setBusy(true);
    try {
      const { data } = await api.post('/auth/register', f);
      saveSession(data);
      nav('/dashboard');
    } catch (err) {
      const d = err.response?.data;
      setError(d?.details?.some((x) => x.field === 'password')
        ? 'Password needs 8+ characters, one uppercase letter and one number.'
        : errMsg(err));
    } finally { setBusy(false); }
  };

  return (
    <div className="min-h-screen flex flex-col justify-center items-center px-4 py-10 relative">
      <div className="absolute top-4 right-4"><ThemeToggle /></div>
      <form
        onSubmit={submit}
        className="w-full max-w-sm bg-white dark:bg-slate-900 p-7 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 space-y-3.5"
      >
        <div className="flex items-center gap-2.5 pb-1">
          <span className="w-9 h-9 rounded-xl bg-indigo-600 text-white grid place-items-center text-sm font-bold">IE</span>
          <div>
            <h1 className="text-lg font-semibold text-slate-900 dark:text-white leading-tight">Create account</h1>
            <p className="text-xs text-slate-600 dark:text-slate-300">Employee self-registration</p>
          </div>
        </div>

        {error && (
          <p className="text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 px-3 py-2 rounded-lg">
            {error}
          </p>
        )}

        {FIELDS.map(([k, label, type, ph, req]) => (
          <label key={k} className="block text-sm">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">{label}</span>
            <input
              type={type}
              placeholder={ph}
              value={f[k]}
              onChange={set(k)}
              required={req}
              className="mt-1 w-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </label>
        ))}

        <button
          disabled={busy}
          className="w-full bg-indigo-600 text-white py-2.5 rounded-lg text-sm font-medium hover:bg-indigo-700 disabled:opacity-60 transition"
        >
          {busy ? 'Creating account…' : 'Register'}
        </button>

        <p className="text-sm text-center text-slate-600 dark:text-slate-300 pt-1">
          Have an account? <Link to="/login" className="text-indigo-600 dark:text-indigo-400 font-medium hover:underline">Sign in</Link>
        </p>
      </form>
    </div>
  );
}
