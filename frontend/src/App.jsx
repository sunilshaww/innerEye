// App.jsx
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './AuthContext';
import ProtectedRoute from './ProtectedRoute';
import Login from './pages/Login';
import Register from './pages/Register';
import EmployeeDashboard from './pages/EmployeeDashboard';
import AttendanceTracking from './pages/AttendanceTracking';
import HRDashboard from './pages/HRDashboard';
import EmployeeDetail from './pages/EmployeeDetail';

function Home() {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={user.role === 'HR' ? '/hr' : '/dashboard'} replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/dashboard" element={<ProtectedRoute roles={['EMPLOYEE']}><EmployeeDashboard /></ProtectedRoute>} />
      <Route path="/attendance" element={<ProtectedRoute roles={['EMPLOYEE']}><AttendanceTracking /></ProtectedRoute>} />
      <Route path="/hr" element={<ProtectedRoute roles={['HR']}><HRDashboard /></ProtectedRoute>} />
      <Route path="/hr/employees/:id" element={<ProtectedRoute roles={['HR']}><EmployeeDetail /></ProtectedRoute>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
