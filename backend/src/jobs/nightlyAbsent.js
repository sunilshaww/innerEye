const cron = require('node-cron');
const pool = require('../db/pool');
const { istDateString, isWeekend } = require('../utils/attendanceCalc');

/**
 * End-of-day processing for one date (default: today in IST).
 *  1. Employees with no record at all        -> ABSENT, 1 leave day deducted
 *  2. Employees who checked in, never out    -> HALF_DAY, 0.5 leave day deducted
 *     (HR can fix this later via the correction endpoint, which reverses the deduction)
 * Skips weekends and holidays. Returns counts so it can be tested.
 */
async function markAbsentees(date = istDateString()) {
  const result = { absent: 0, missedCheckout: 0 };
  if (isWeekend(date)) return result;
  const client = await pool.connect();
  try {
    const hol = await client.query('SELECT 1 FROM holidays WHERE holiday_date=$1', [date]);
    if (hol.rowCount) return result;

    await client.query('BEGIN');

    const { rows: missing } = await client.query(
      `SELECT u.id FROM users u
       WHERE u.role='EMPLOYEE' AND u.is_active
         AND NOT EXISTS (SELECT 1 FROM attendance a WHERE a.user_id=u.id AND a.work_date=$1)`, [date]);
    for (const u of missing) {
      const ins = await client.query(
        `INSERT INTO attendance (user_id, work_date, status, note)
         VALUES ($1,$2,'ABSENT','Auto-marked: no check-in') RETURNING id`, [u.id, date]);
      await client.query(
        `INSERT INTO leave_ledger (user_id, ledger_date, days, reason, attendance_id)
         VALUES ($1,$2,1,'ABSENT',$3)`, [u.id, date, ins.rows[0].id]);
      await client.query('UPDATE users SET leave_balance = leave_balance - 1 WHERE id=$1', [u.id]);
    }
    result.absent = missing.length;

    const { rows: open } = await client.query(
      `UPDATE attendance SET status='HALF_DAY', note='Auto-closed: missed check-out'
       WHERE work_date=$1 AND status='IN_PROGRESS' AND check_in IS NOT NULL AND check_out IS NULL
       RETURNING id, user_id`, [date]);
    for (const a of open) {
      await client.query(
        `INSERT INTO leave_ledger (user_id, ledger_date, days, reason, attendance_id)
         VALUES ($1,$2,0.5,'HALF_DAY',$3)`, [a.user_id, date, a.id]);
      await client.query('UPDATE users SET leave_balance = leave_balance - 0.5 WHERE id=$1', [a.user_id]);
    }
    result.missedCheckout = open.length;

    await client.query('COMMIT');
    return result;
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    throw e;
  } finally { client.release(); }
}

// 23:59 IST every day
cron.schedule('59 23 * * *', () => {
  markAbsentees().then((r) => console.log('nightly job', r)).catch((e) => console.error('nightly job failed', e));
}, { timezone: 'Asia/Kolkata' });

module.exports = { markAbsentees };
