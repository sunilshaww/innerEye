const { z } = require('zod');
const pool = require('../db/pool');
const {
  istDateString, isLateCheckIn, workedMinutes, resolveStatus,
} = require('../utils/attendanceCalc');

const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');
const rangeSchema = z.object({ from: dateStr, to: dateStr });

// GET /api/hr/summary?days=7|30  -> stat cards + trend
exports.summary = async (req, res, next) => {
  try {
    const today = istDateString();
    const days = req.query.days === '30' ? 30 : 7;
    const [totals, trend] = await Promise.all([
      pool.query(
        `SELECT
           (SELECT COUNT(*) FROM users WHERE role='EMPLOYEE' AND is_active)::int AS total_employees,
           COUNT(*) FILTER (WHERE a.check_in IS NOT NULL)::int AS checked_in,
           COUNT(*) FILTER (WHERE a.is_late)::int              AS late_today,
           COUNT(*) FILTER (WHERE a.status='ON_LEAVE')::int    AS on_leave
         FROM attendance a JOIN users u ON u.id=a.user_id
         WHERE a.work_date=$1 AND u.role='EMPLOYEE' AND u.is_active`, [today]),
      pool.query(
        `SELECT to_char(d::date,'YYYY-MM-DD') AS date,
                COUNT(a.id) FILTER (WHERE a.check_in IS NOT NULL)::int AS present,
                COUNT(a.id) FILTER (WHERE a.is_late)::int AS late
         FROM generate_series($1::date - ($2::int - 1), $1::date, INTERVAL '1 day') d
         LEFT JOIN attendance a ON a.work_date = d::date
         LEFT JOIN users u ON u.id = a.user_id AND u.role='EMPLOYEE' AND u.is_active
         WHERE a.id IS NULL OR u.id IS NOT NULL
         GROUP BY d ORDER BY d`, [today, days]),
    ]);
    const t = totals.rows[0];
    res.json({
      date: today,
      days,
      totalEmployees: t.total_employees,
      checkedIn: t.checked_in,
      // before the nightly job runs, "not yet in" is the live equivalent of absent
      notCheckedIn: t.total_employees - t.checked_in - t.on_leave,
      lateToday: t.late_today,
      onLeave: t.on_leave,
      trend: trend.rows,
    });
  } catch (e) { next(e); }
};

// GET /api/hr/employees?q=&department=
exports.listEmployees = async (req, res, next) => {
  try {
    const q = (req.query.q || '').toString().trim();
    const dept = (req.query.department || '').toString().trim();
    const { rows } = await pool.query(
      `SELECT u.id, u.emp_code, u.name, u.email, u.department, u.designation, u.leave_balance,
              a.status AS today_status, a.check_in, a.check_out, a.is_late
       FROM users u
       LEFT JOIN attendance a ON a.user_id=u.id AND a.work_date=$1
       WHERE u.role='EMPLOYEE' AND u.is_active
         AND ($2::text IS NULL OR u.name ILIKE $2 OR u.emp_code ILIKE $2 OR u.email ILIKE $2)
         AND ($3::text IS NULL OR u.department = $3)
       ORDER BY u.name`,
      [istDateString(), q ? `%${q}%` : null, dept || null]);
    res.json(rows.map((r) => ({ ...r, leave_balance: Number(r.leave_balance) })));
  } catch (e) { next(e); }
};

// GET /api/hr/employees/:id/attendance?from=&to=
exports.employeeAttendance = async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid employee id' });
    const { from, to } = rangeSchema.parse(req.query);
    const [emp, att, ledger] = await Promise.all([
      pool.query(
        `SELECT id, emp_code, name, email, department, designation, leave_balance
         FROM users WHERE id=$1 AND role='EMPLOYEE'`, [id]),
      pool.query(
        `SELECT id, to_char(work_date,'YYYY-MM-DD') AS work_date, check_in, check_out,
                worked_minutes, status, is_late, note
         FROM attendance WHERE user_id=$1 AND work_date BETWEEN $2 AND $3
         ORDER BY work_date DESC`, [id, from, to]),
      pool.query(
        `SELECT to_char(ledger_date,'YYYY-MM-DD') AS date, days, reason
         FROM leave_ledger WHERE user_id=$1 AND ledger_date BETWEEN $2 AND $3
         ORDER BY ledger_date DESC`, [id, from, to]),
    ]);
    if (!emp.rows[0]) return res.status(404).json({ error: 'Employee not found' });
    res.json({
      employee: { ...emp.rows[0], leave_balance: Number(emp.rows[0].leave_balance) },
      attendance: att.rows,
      deductions: ledger.rows.map((r) => ({ ...r, days: Number(r.days) })),
    });
  } catch (e) { next(e); }
};

// PATCH /api/hr/attendance/:id  -> HR correction with mandatory audit note
const patchSchema = z.object({
  checkIn: z.string().datetime({ offset: true }),
  checkOut: z.string().datetime({ offset: true }).nullable().optional(),
  note: z.string().min(5).max(300),
});

exports.correctAttendance = async (req, res, next) => {
  const client = await pool.connect();
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid attendance id' });
    const d = patchSchema.parse(req.body);
    const ci = new Date(d.checkIn);
    const co = d.checkOut ? new Date(d.checkOut) : null;
    if (co && co < ci) return res.status(400).json({ error: 'Check-out cannot be before check-in' });

    await client.query('BEGIN');
    const { rows } = await client.query(
      `SELECT *, to_char(work_date,'YYYY-MM-DD') AS wd FROM attendance WHERE id=$1 FOR UPDATE`, [id]);
    const rec = rows[0];
    if (!rec) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'Record not found' }); }

    // 1. reverse the old working-hours deduction (late-mark deductions are left untouched)
    const old = await client.query(
      `DELETE FROM leave_ledger WHERE attendance_id=$1 AND reason IN ('ABSENT','HALF_DAY') RETURNING days`, [id]);
    const refund = old.rows.reduce((s, r) => s + Number(r.days), 0);

    // 2. recompute with the same rules as normal check-out
    let mins = 0, status = 'IN_PROGRESS', deduction = 0;
    if (co) {
      mins = workedMinutes(ci, co);
      ({ status, deduction } = resolveStatus(mins));
    }
    const upd = await client.query(
      `UPDATE attendance
       SET check_in=$1, check_out=$2, worked_minutes=$3, status=$4, is_late=$5, note=$6, edited_by=$7
       WHERE id=$8 RETURNING *`,
      [ci, co, mins, status, isLateCheckIn(ci), d.note, req.user.id, id]);

    // 3. apply the new deduction and fix the balance by the net difference
    if (deduction > 0) {
      await client.query(
        `INSERT INTO leave_ledger (user_id, ledger_date, days, reason, attendance_id)
         VALUES ($1,$2,$3,$4,$5)`,
        [rec.user_id, rec.wd, deduction, status === 'ABSENT' ? 'ABSENT' : 'HALF_DAY', id]);
    }
    const net = refund - deduction;
    if (net !== 0) {
      await client.query('UPDATE users SET leave_balance = leave_balance + $1 WHERE id=$2', [net, rec.user_id]);
    }
    await client.query('COMMIT');
    res.json({ attendance: upd.rows[0], leaveRefunded: refund, leaveDeducted: deduction });
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    next(e);
  } finally { client.release(); }
};

// GET /api/hr/report?from=&to=&format=csv|json
const csvCell = (v) => {
  let s = v == null ? '' : String(v);
  if (/^[=+\-@]/.test(s)) s = "'" + s;           // block CSV/Excel formula injection
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

exports.report = async (req, res, next) => {
  try {
    const { from, to } = rangeSchema.parse(req.query);
    const { rows } = await pool.query(
      `SELECT u.emp_code, u.name, u.department,
              COUNT(a.id) FILTER (WHERE a.status='PRESENT')::int  AS present_days,
              COUNT(a.id) FILTER (WHERE a.status='HALF_DAY')::int AS half_days,
              COUNT(a.id) FILTER (WHERE a.status='ABSENT')::int   AS absent_days,
              COUNT(a.id) FILTER (WHERE a.is_late)::int           AS late_marks,
              COALESCE(SUM(a.worked_minutes),0)::int              AS total_minutes,
              (SELECT COALESCE(SUM(l.days),0) FROM leave_ledger l
                WHERE l.user_id=u.id AND l.ledger_date BETWEEN $1 AND $2) AS leave_deducted,
              u.leave_balance
       FROM users u
       LEFT JOIN attendance a ON a.user_id=u.id AND a.work_date BETWEEN $1 AND $2
       WHERE u.role='EMPLOYEE' AND u.is_active
       GROUP BY u.id ORDER BY u.name`, [from, to]);

    const data = rows.map((r) => ({
      ...r,
      total_hours: (r.total_minutes / 60).toFixed(2),
      leave_deducted: Number(r.leave_deducted),
      leave_balance: Number(r.leave_balance),
    }));

    if (req.query.format === 'csv') {
      const cols = ['emp_code','name','department','present_days','half_days','absent_days',
                    'late_marks','total_hours','leave_deducted','leave_balance'];
      const csv = [cols.join(','), ...data.map((r) => cols.map((c) => csvCell(r[c])).join(','))].join('\n');
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="attendance_${from}_to_${to}.csv"`);
      return res.send(csv);
    }
    res.json(data);
  } catch (e) { next(e); }
};
