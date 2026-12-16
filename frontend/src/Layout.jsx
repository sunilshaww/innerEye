import { Link, useLocation } from 'react-router-dom';
import { useAuth } from './AuthContext';

export default function Layout({ title, children }) {
  const { user, logout } = useAuth();
  const { pathname } = useLocation();

  const navLink = (to, label) => {
    const active = pathname === to;
    return (
      <Link
        to={to}
        className={`px-3 py-1.5 rounded-md text-sm font-medium transition ${
          active ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600 hover:bg-slate-100'
        }`}
      >
        {label}
      </Link>
    );
  };

  return (
    <div className="min-h-screen">
      <header className="bg-white border-b">
        <div className="max-w-6xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-4">
            <h1 className="font-semibold text-lg">{title}</h1>
            <nav className="flex items-center gap-1">
              {user?.role === 'EMPLOYEE' && (
                <>
                  {navLink('/dashboard', 'Dashboard')}
                  {navLink('/attendance', 'Status Tracking')}
                </>
              )}
              {user?.role === 'HR' && navLink('/hr', 'HR Dashboard')}
            </nav>
          </div>
          <div className="flex items-center gap-4 text-sm">
            <span className="text-slate-600">
              {user?.name} · {user?.empCode || user?.role}
            </span>
            <button onClick={logout} className="px-3 py-1.5 rounded-md border hover:bg-slate-100">Logout</button>
          </div>
        </div>
      </header>
      <main className="max-w-6xl mx-auto px-4 py-6">{children}</main>
    </div>
  );
}
