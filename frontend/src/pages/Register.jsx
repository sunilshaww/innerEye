import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api, { errMsg } from '../api';
import { useAuth } from '../AuthContext';

export default function Register() {
  const [f, setF] = useState({ name: '', email: '', password: '', department: '', designation: '' });
  const [error, setError] = useState('');
  const { saveSession } = useAuth();
  const nav = useNavigate();
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const { data } = await api.post('/auth/register', f);
      saveSession(data);
      nav('/dashboard');
    } catch (err) {
      const d = err.response?.data;
      setError(d?.details?.some((x) => x.field === 'password')
        ? 'Password needs 8+ characters, one uppercase letter and one number.'
        : errMsg(err));
    }
  };

  return (
    <div className="min-h-screen grid place-items-center px-4">
      <form onSubmit={submit} className="w-full max-w-sm bg-white p-6 rounded-xl shadow-sm border space-y-3">
        <h1 className="text-xl font-semibold">Create employee account</h1>
        {error && <p className="text-sm text-red-600 bg-red-50 p-2 rounded">{error}</p>}
        {[['name', 'Full name', 'text'], ['email', 'Email', 'email'], ['password', 'Password', 'password'],
          ['department', 'Department', 'text'], ['designation', 'Designation', 'text']].map(([k, ph, type]) => (
          <input key={k} type={type} placeholder={ph} value={f[k]} onChange={set(k)}
            required={['name', 'email', 'password'].includes(k)} className="w-full border rounded-md px-3 py-2" />
        ))}
        <button className="w-full bg-indigo-600 text-white py-2 rounded-md hover:bg-indigo-700">Register</button>
        <p className="text-sm text-center text-slate-500">
          Have an account? <Link to="/login" className="text-indigo-600">Sign in</Link>
        </p>
      </form>
    </div>
  );
}
