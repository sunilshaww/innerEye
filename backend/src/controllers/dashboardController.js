const pool = require('../db/pool');
const { istDateString } = require('../utils/attendanceCalc');

const monthParam = (m) => (/^\d{4}-(0[1-9]|1[0-2])$/.test(m || '') ? m : istDateString().slice(0, 7));

// GET /api/attendance/my?month=YYYY-MM  -> day-by-day rows (calendar + history table)
exports.myAttendance = async (req, res, next) => {
  try {
    const from = monthParam(req.query.month) + '-01';
    const { rows } = await pool.query(
      `SELECT a.id, to_char(a.work_date,'YYYY-MM-DD') AS work_date, a.check_in, a.check_out,
              a.worked_minutes, a.status, a.is_late, a.note,
              COALESCE(l.deducted_days, 0)::numeric(4,1) AS deducted_days,
              COALESCE(l.deduction_reasons, ARRAY[]::text[]) AS deduction_reasons
       FROM attendance a
       LEFT JOIN (
         SELECT attendance_id,
                SUM(days) AS deducted_days,
                ARRAY_AGG(reason || ':' || days::text ORDER BY id) AS deduction_reasons
         FROM leave_ledger
         WHERE attendance_id IS NOT NULL
         GROUP BY attendance_id
       ) l ON l.attendance_id = a.id
       WHERE a.user_id=$1 AND a.work_date >= $2::date AND a.work_date < ($2::date + INTERVAL '1 month')
       ORDER BY a.work_date DESC`, [req.user.id, from]);
    res.json(rows.map((r) => ({ ...r, deducted_days: Number(r.deducted_days) })));
  } catch (e) { next(e); }
};

// GET /api/dashboard/employee?month=YYYY-MM
exports.employeeDashboard = async (req, res, next) => {
  try {
    const month = monthParam(req.query.month);
    const from = month + '-01';
    const [stats, user, ledger, today, holidays] = await Promise.all([
      pool.query(
        `SELECT COUNT(*) FILTER (WHERE status='PRESENT')::int  AS present_days,
                COUNT(*) FILTER (WHERE status='HALF_DAY')::int AS half_days,
                COUNT(*) FILTER (WHERE status='ABSENT')::int   AS absent_days,
                COUNT(*) FILTER (WHERE is_late)::int           AS late_marks,
                COALESCE(SUM(worked_minutes),0)::int           AS total_minutes
         FROM attendance
         WHERE user_id=$1 AND work_date >= $2::date AND work_date < ($2::date + INTERVAL '1 month')`,
        [req.user.id, from]),
      pool.query('SELECT leave_balance FROM users WHERE id=$1', [req.user.id]),
      pool.query(
        `SELECT to_char(ledger_date,'YYYY-MM-DD') AS date, days, reason, attendance_id
         FROM leave_ledger WHERE user_id=$1 ORDER BY ledger_date DESC, id DESC LIMIT 15`,
        [req.user.id]),
      pool.query(
        `SELECT id, check_in, check_out, worked_minutes, status, is_late
         FROM attendance WHERE user_id=$1 AND work_date=$2`,
        [req.user.id, istDateString()]),
      pool.query(
        `SELECT to_char(holiday_date,'YYYY-MM-DD') AS date, name
         FROM holidays
         WHERE holiday_date >= $1::date AND holiday_date < ($1::date + INTERVAL '1 month')
         ORDER BY holiday_date`,
        [from]),
    ]);
    res.json({
      month,
      today: today.rows[0] || null,
      stats: stats.rows[0],
      leaveBalance: Number(user.rows[0].leave_balance),
      recentDeductions: ledger.rows.map((r) => ({ ...r, days: Number(r.days) })),
      holidays: holidays.rows,
    });
  } catch (e) { next(e); }
};
