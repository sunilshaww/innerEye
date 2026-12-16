require('dotenv').config();
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const { rateLimit } = require('express-rate-limit');
const { ZodError } = require('zod');
const auth = require('./controllers/authController');
const att = require('./controllers/attendanceController');
const dash = require('./controllers/dashboardController');
const hr = require('./controllers/hrController');
const { requireAuth, requireRole } = require('./middleware/auth');
require('./jobs/nightlyAbsent');

const app = express();
app.use(helmet());
app.use(cors({ origin: process.env.FRONTEND_URL || 'http://localhost:5173' }));
app.use(express.json({ limit: '10kb' }));

app.use('/api/auth', rateLimit({ windowMs: 15 * 60 * 1000, limit: 50 }));
app.post('/api/auth/register', auth.register);
app.post('/api/auth/login', auth.login);
app.get('/api/auth/me', requireAuth, auth.me);

app.post('/api/attendance/check-in', requireAuth, requireRole('EMPLOYEE'), att.checkIn);
app.post('/api/attendance/check-out', requireAuth, requireRole('EMPLOYEE'), att.checkOut);
app.get('/api/attendance/today', requireAuth, att.today);
app.get('/api/attendance/my', requireAuth, dash.myAttendance);
app.get('/api/dashboard/employee', requireAuth, dash.employeeDashboard);

// HR-only (role enforced on the server)
const hrOnly = [requireAuth, requireRole('HR')];
app.get('/api/hr/summary', hrOnly, hr.summary);
app.get('/api/hr/employees', hrOnly, hr.listEmployees);
app.get('/api/hr/employees/:id/attendance', hrOnly, hr.employeeAttendance);
app.patch('/api/hr/attendance/:id', hrOnly, hr.correctAttendance);
app.get('/api/hr/report', hrOnly, hr.report);

app.use((err, req, res, next) => {
  if (err instanceof ZodError)
    return res.status(400).json({ error: 'Validation failed', details: err.issues.map((i) => ({ field: i.path.join('.'), message: i.message })) });
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});

app.listen(process.env.PORT || 5000, () => console.log('API running'));
