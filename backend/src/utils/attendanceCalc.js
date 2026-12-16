const R = require('../config/rules');

const toIST = (d) => new Date(d.getTime() + R.TZ_OFFSET_MIN * 60000);

// 'YYYY-MM-DD' in IST
const istDateString = (d = new Date()) => toIST(d).toISOString().slice(0, 10);

const isWeekend = (dateStr) => {
  const day = new Date(dateStr + 'T00:00:00Z').getUTCDay(); // 0 Sun, 6 Sat
  return day === 0 || day === 6;
};

const isLateCheckIn = (checkIn) => {
  const ist = toIST(checkIn);
  const mins = ist.getUTCHours() * 60 + ist.getUTCMinutes();
  return mins > R.SHIFT_START_MIN + R.GRACE_MIN;
};

const workedMinutes = (checkIn, checkOut) =>
  Math.max(0, Math.floor((checkOut - checkIn) / 60000));

// returns { status, deduction }
const resolveStatus = (minutes) => {
  if (minutes >= R.FULL_DAY_MIN) return { status: 'PRESENT', deduction: 0 };
  if (minutes >= R.HALF_DAY_MIN) return { status: 'HALF_DAY', deduction: 0.5 };
  return { status: 'ABSENT', deduction: 1 };
};

const formatHours = (minutes) =>
  `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, '0')}m`;

module.exports = {
  istDateString, isWeekend, isLateCheckIn, workedMinutes, resolveStatus, formatHours,
};
