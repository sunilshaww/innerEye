import { Link, useLocation } from 'react-router-dom';
import { useAuth } from './AuthContext';
import { ThemeToggle } from './ThemeContext';

export default function Layout({ title, children }) {
  const { user, logout } = useAuth();
  const { pathname } = useLocation();

  const navLink = (to, label) => {
    const active = pathname === to;
    return (
      <Link
        to={to}
        className={`px-3 py-1.5 rounded-lg text-sm font-medium transition ${
          active
            ? 'bg-indigo-600 text-white dark:bg-indigo-500 dark:text-white'
            : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
        }`}
      >
        {label}
      </Link>
    );
  };

  return (
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-20 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-6xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-lg bg-indigo-600 text-white grid place-items-center text-sm font-bold">IE</span>
              <div>
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400 leading-none">InnerEye Attendance</div>
                <h1 className="font-semibold text-base text-slate-900 dark:text-white leading-tight">{title}</h1>
              </div>
            </div>
            <nav className="flex items-center gap-1.5 sm:ml-2">
              {user?.role === 'EMPLOYEE' && (
                <>
                  {navLink('/dashboard', 'Dashboard')}
                  {navLink('/attendance', 'Status Tracking')}
                </>
              )}
              {user?.role === 'HR' && navLink('/hr', 'HR Dashboard')}
            </nav>
          </div>
          <div className="flex items-center gap-2.5 text-sm">
            <span className="hidden sm:inline text-slate-600 dark:text-slate-300">
              {user?.name} · <span className="font-semibold text-slate-900 dark:text-white">{user?.empCode || user?.role}</span>
            </span>
            <ThemeToggle />
            <button
              onClick={logout}
              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-700 transition"
            >
              Logout
            </button>
          </div>
        </div>
      </header>
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 py-6">{children}</main>
    </div>
  );
}
