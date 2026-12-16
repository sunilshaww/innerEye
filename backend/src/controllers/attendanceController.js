const pool = require('../db/pool');
const R = require('../config/rules');
const {
  istDateString, isWeekend, isLateCheckIn, workedMinutes, resolveStatus,
} = require('../utils/attendanceCalc');

// Deduct leave + write ledger row (must be called inside a transaction)
async function deduct(client, userId, date, days, reason, attendanceId) {
  if (days <= 0) return;
  await client.query(
    `INSERT INTO leave_ledger (user_id, ledger_date, days, reason, attendance_id)
     VALUES ($1,$2,$3,$4,$5)`, [userId, date, days, reason, attendanceId]);
  await client.query(
    'UPDATE users SET leave_balance = leave_balance - $1 WHERE id=$2', [days, userId]);
}

exports.checkIn = async (req, res, next) => {
  const client = await pool.connect();
  try {
    const now = new Date();
    const workDate = istDateString(now);
    if (isWeekend(workDate))
      return res.status(400).json({ error: 'Today is a weekend, no check-in required' });

    const holiday = await client.query('SELECT 1 FROM holidays WHERE holiday_date=$1', [workDate]);
    if (holiday.rowCount) return res.status(400).json({ error: 'Today is a holiday' });

    await client.query('BEGIN');
    const late = isLateCheckIn(now);
    const ins = await client.query(
      `INSERT INTO attendance (user_id, work_date, check_in, is_late)
       VALUES ($1,$2,$3,$4) ON CONFLICT (user_id, work_date) DO NOTHING RETURNING *`,
      [req.user.id, workDate, now, late]);
    if (!ins.rowCount) {
      const existing = await client.query(
        'SELECT status FROM attendance WHERE user_id=$1 AND work_date=$2',
        [req.user.id, workDate]
      );
      await client.query('ROLLBACK');
      const msg = existing.rows[0]?.status === 'ON_LEAVE'
        ? 'You are marked on approved leave today'
        : 'Already checked in today';
      return res.status(409).json({ error: msg });
    }

    // every Nth late mark in the month => half-day leave deduction
    let lateDeduction = 0;
    if (late) {
      const monthStart = workDate.slice(0, 8) + '01';
      const { rows } = await client.query(
        `SELECT COUNT(*)::int AS c FROM attendance
         WHERE user_id=$1 AND is_late AND work_date >= $2 AND work_date <= $3`,
        [req.user.id, monthStart, workDate]);
      if (rows[0].c % R.LATE_MARKS_PER_HALF_DAY === 0) {
        lateDeduction = 0.5;
        await deduct(client, req.user.id, workDate, 0.5, 'LATE_MARKS', ins.rows[0].id);
      }
    }
    await client.query('COMMIT');
    res.status(201).json({ attendance: ins.rows[0], isLate: late, lateDeduction });
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    next(e);
  } finally { client.release(); }
};

exports.checkOut = async (req, res, next) => {
  const client = await pool.connect();
  try {
    const now = new Date();
    const workDate = istDateString(now);
    await client.query('BEGIN');
    const { rows } = await client.query(
      'SELECT * FROM attendance WHERE user_id=$1 AND work_date=$2 FOR UPDATE',
      [req.user.id, workDate]);
    const rec = rows[0];
    if (!rec) { await client.query('ROLLBACK'); return res.status(400).json({ error: 'You have not checked in today' }); }
    if (rec.check_out) { await client.query('ROLLBACK'); return res.status(409).json({ error: 'Already checked out today' }); }

    const mins = workedMinutes(new Date(rec.check_in), now);
    const { status, deduction } = resolveStatus(mins);
    const upd = await client.query(
      `UPDATE attendance SET check_out=$1, worked_minutes=$2, status=$3 WHERE id=$4 RETURNING *`,
      [now, mins, status, rec.id]);
    await deduct(client, req.user.id, workDate, deduction, status === 'ABSENT' ? 'ABSENT' : 'HALF_DAY', rec.id);
    await client.query('COMMIT');
    res.json({ attendance: upd.rows[0], workedMinutes: mins, status, leaveDeducted: deduction });
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    next(e);
  } finally { client.release(); }
};

exports.today = async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      'SELECT * FROM attendance WHERE user_id=$1 AND work_date=$2',
      [req.user.id, istDateString()]);
    res.json(rows[0] || null);
  } catch (e) { next(e); }
};
