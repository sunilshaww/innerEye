const {
  istDateString, isWeekend, isLateCheckIn, workedMinutes, resolveStatus, formatHours,
} = require('./attendanceCalc');

describe('isLateCheckIn (shift 09:30, grace 15 min, IST)', () => {
  test('09:30 IST is on time',  () => expect(isLateCheckIn(new Date('2026-12-16T04:00:00Z'))).toBe(false));
  test('09:45 IST is NOT late', () => expect(isLateCheckIn(new Date('2026-12-16T04:15:00Z'))).toBe(false));
  test('09:46 IST is late',     () => expect(isLateCheckIn(new Date('2026-12-16T04:16:00Z'))).toBe(true));
  test('09:00 IST is on time',  () => expect(isLateCheckIn(new Date('2026-12-16T03:30:00Z'))).toBe(false));
});

describe('resolveStatus', () => {
  test('exactly 8h is PRESENT', () => expect(resolveStatus(480)).toEqual({ status: 'PRESENT', deduction: 0 }));
  test('7h59m is HALF_DAY',     () => expect(resolveStatus(479)).toEqual({ status: 'HALF_DAY', deduction: 0.5 }));
  test('exactly 4h is HALF_DAY',() => expect(resolveStatus(240).status).toBe('HALF_DAY'));
  test('3h59m is ABSENT',       () => expect(resolveStatus(239)).toEqual({ status: 'ABSENT', deduction: 1 }));
  test('0 minutes is ABSENT',   () => expect(resolveStatus(0).deduction).toBe(1));
});

describe('workedMinutes & formatHours', () => {
  test('computes minutes', () =>
    expect(workedMinutes(new Date('2026-12-16T04:00:00Z'), new Date('2026-12-16T12:30:00Z'))).toBe(510));
  test('never negative', () =>
    expect(workedMinutes(new Date('2026-12-16T12:00:00Z'), new Date('2026-12-16T04:00:00Z'))).toBe(0));
  test('formats hours with zero-padded minutes', () =>
    expect(formatHours(515)).toBe('8h 35m'));
});

describe('IST date handling', () => {
  test('00:30 IST belongs to the next IST day', () =>
    expect(istDateString(new Date('2026-12-16T19:00:00Z'))).toBe('2026-12-17'));
  test('Saturday and Sunday are weekends', () => {
    expect(isWeekend('2026-12-19')).toBe(true);
    expect(isWeekend('2026-12-20')).toBe(true);
  });
  test('Monday is a working day', () => expect(isWeekend('2026-12-21')).toBe(false));
});
