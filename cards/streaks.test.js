// Review streaks (cards/streaks.js): the runs of days, the day an instant falls on in a zone.
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const { computeStreaks, dayIn } = require('./streaks.js');

const MODULE = path.join(__dirname, 'streaks.js');

test('computeStreaks: no day at all gives 0 and 0', () => {
  assert.deepEqual(computeStreaks([], '2026-03-29'), { current_streak: 0, longest_streak: 0 });
  assert.deepEqual(computeStreaks([null, '', 42, '2026-02-30'], '2026-03-29'), { current_streak: 0, longest_streak: 0 });
});

test('computeStreaks: the current streak ends today when today was reviewed', () => {
  assert.deepEqual(computeStreaks(['2026-03-29'], '2026-03-29'), { current_streak: 1, longest_streak: 1 });
  assert.deepEqual(
    computeStreaks(['2026-03-27', '2026-03-28', '2026-03-29'], '2026-03-29'),
    { current_streak: 3, longest_streak: 3 },
  );
});

test('computeStreaks: the current streak ends yesterday when today is not reviewed yet', () => {
  assert.deepEqual(computeStreaks(['2026-03-28'], '2026-03-29'), { current_streak: 1, longest_streak: 1 });
  assert.deepEqual(
    computeStreaks(['2026-03-26', '2026-03-27', '2026-03-28'], '2026-03-29'),
    { current_streak: 3, longest_streak: 3 },
  );
});

test('computeStreaks: a break before today or yesterday means no current streak', () => {
  assert.deepEqual(computeStreaks(['2026-03-27'], '2026-03-29'), { current_streak: 0, longest_streak: 1 });
  assert.deepEqual(
    computeStreaks(['2026-03-25', '2026-03-26', '2026-03-27'], '2026-03-29'),
    { current_streak: 0, longest_streak: 3 },
  );
});

test('computeStreaks: the longest run is kept apart from the current one', () => {
  const days = [
    '2026-01-04', '2026-01-05', '2026-01-06', '2026-01-07', // four in a row, old
    '2026-02-10', '2026-02-12', // a break inside
    '2026-03-27', '2026-03-28', '2026-03-29', // three in a row, up to today
  ];
  assert.deepEqual(computeStreaks(days, '2026-03-29'), { current_streak: 3, longest_streak: 4 });
  assert.deepEqual(computeStreaks(['2026-01-04', '2026-01-06'], '2026-03-29'), { current_streak: 0, longest_streak: 1 });
});

test('computeStreaks: days come in any order and repeat', () => {
  const days = ['2026-03-29', '2026-03-27', '2026-03-29', '2026-03-28', '2026-03-27'];
  assert.deepEqual(computeStreaks(days, '2026-03-29'), { current_streak: 3, longest_streak: 3 });
});

test('computeStreaks: the array given is not changed', () => {
  const days = Object.freeze(['2026-03-29', '2026-03-27', '2026-03-27', null, '2026-03-28']);
  const before = [...days];
  const result = computeStreaks(days, '2026-03-29');
  assert.deepEqual(days, before);
  assert.deepEqual(result, { current_streak: 3, longest_streak: 3 });
});

test('computeStreaks: what is not a real day is ignored', () => {
  const days = [
    null, undefined, 20260329, '2026-02-30', '2026-3-1', '', ' 2026-03-29', '2026-03-29 ', '2026-13-01',
    '2026-00-10', '2026-03-00', '2026-03-32', '29/03/2026', '2026-03-29T10:00:00Z', '2025-02-29', {}, ['2026-03-29'],
    '2026-03-29', '2026-03-28',
  ];
  assert.deepEqual(computeStreaks(days, '2026-03-29'), { current_streak: 2, longest_streak: 2 });
});

test('computeStreaks: real leap days count, and so do the days around them', () => {
  assert.deepEqual(
    computeStreaks(['2024-02-28', '2024-02-29', '2024-03-01'], '2024-03-01'),
    { current_streak: 3, longest_streak: 3 },
  );
  assert.deepEqual(
    computeStreaks(['2000-02-28', '2000-02-29', '2000-03-01'], '2000-03-01'),
    { current_streak: 3, longest_streak: 3 },
  );
  // 2023 and 1900 have no 29th of February: the 28th and the 1st are then side by side
  assert.deepEqual(
    computeStreaks(['2023-02-28', '2023-02-29', '2023-03-01'], '2023-03-01'),
    { current_streak: 2, longest_streak: 2 },
  );
  assert.deepEqual(
    computeStreaks(['1900-02-28', '1900-02-29', '1900-03-01'], '1900-03-01'),
    { current_streak: 2, longest_streak: 2 },
  );
});

test('computeStreaks: consecutive days cross months and years', () => {
  assert.deepEqual(
    computeStreaks(['2025-12-30', '2025-12-31', '2026-01-01', '2026-01-02'], '2026-01-02'),
    { current_streak: 4, longest_streak: 4 },
  );
  assert.deepEqual(
    computeStreaks(['0999-12-30', '0999-12-31', '1000-01-01'], '1000-01-01'),
    { current_streak: 3, longest_streak: 3 },
  );
});

test('computeStreaks: a day after today is ignored, for both figures', () => {
  const days = ['2026-03-28', '2026-03-29', '2026-03-30', '2026-03-31', '2026-04-01', '2026-04-02'];
  assert.deepEqual(computeStreaks(days, '2026-03-29'), { current_streak: 2, longest_streak: 2 });
  assert.deepEqual(computeStreaks(['2026-03-30', '2026-03-31'], '2026-03-29'), { current_streak: 0, longest_streak: 0 });
  // yesterday and tomorrow around an unreviewed today: tomorrow still does not count
  assert.deepEqual(
    computeStreaks(['2026-03-28', '2026-03-30'], '2026-03-29'),
    { current_streak: 1, longest_streak: 1 },
  );
});

test('computeStreaks: a today that cannot be read leaves no current streak', () => {
  for (const today of [null, undefined, 20260329, '2026-02-30', '2026-3-1', '']) {
    const result = computeStreaks(['2026-03-28', '2026-03-29'], today);
    assert.equal(result.current_streak, 0, `current_streak for today=${String(today)}`);
    assert.equal(result.longest_streak, 2, `longest_streak for today=${String(today)}`);
  }
});

test('computeStreaks: no array, no streak', () => {
  assert.deepEqual(computeStreaks(null, '2026-03-29'), { current_streak: 0, longest_streak: 0 });
  assert.deepEqual(computeStreaks(undefined, '2026-03-29'), { current_streak: 0, longest_streak: 0 });
});

test('computeStreaks: 50,000 days in under 200 ms', () => {
  const days = [];
  const first = Date.UTC(2000, 0, 1);
  for (let i = 0; i < 50000; i++) days.push(new Date(first + i * 86400000).toISOString().slice(0, 10));
  const today = days[days.length - 1];
  let best = Infinity, result;
  for (let run = 0; run < 3; run++) {
    const start = process.hrtime.bigint();
    result = computeStreaks(days, today);
    const ms = Number(process.hrtime.bigint() - start) / 1e6;
    if (ms < best) best = ms;
  }
  assert.deepEqual(result, { current_streak: 50000, longest_streak: 50000 });
  assert.ok(best < 200, `50000 days took ${best.toFixed(1)} ms`);
});

test('dayIn: an instant falls on a day in its zone', () => {
  assert.equal(dayIn('2026-03-29T10:00:00Z', 'UTC'), '2026-03-29');
  assert.equal(dayIn('2026-03-29T00:30:00Z', 'Europe/Paris'), '2026-03-29');
  assert.equal(dayIn('2026-03-29T00:30:00+01:00', 'UTC'), '2026-03-28');
  assert.equal(dayIn('2026-03-29T00:30:00+01:00', 'Europe/Paris'), '2026-03-29');
  assert.equal(dayIn('2026-03-29T00:30:00Z', 'America/New_York'), '2026-03-28');
  assert.equal(dayIn('2026-03-29T10:00:00Z', 'Pacific/Kiritimati'), '2026-03-30');
  assert.equal(dayIn('2026-03-29T10:00:00Z', 'Pacific/Pago_Pago'), '2026-03-28');
  assert.equal(dayIn('2026-03-29T23:59:59.999Z', 'UTC'), '2026-03-29');
  assert.equal(dayIn('2026-03-29T00:00:00-11:00', 'UTC'), '2026-03-29');
  assert.equal(dayIn('2026-03-29T00:00:00-1100', 'UTC'), '2026-03-29');
  assert.equal(dayIn('2026-03-29 10:00:00+02:00', 'UTC'), '2026-03-29');
  assert.equal(dayIn('2026-01-01T00:00:00Z', 'Asia/Tokyo'), '2026-01-01');
  assert.equal(dayIn('2025-12-31T23:30:00Z', 'Asia/Tokyo'), '2026-01-01');
  assert.equal(dayIn('0999-12-31T23:59:59Z', 'UTC'), '0999-12-31');
  assert.equal(dayIn('1000-01-01T00:00:00Z', 'UTC'), '1000-01-01');
  assert.equal(dayIn('0001-01-01T00:00:00Z', 'UTC'), '0001-01-01');
  assert.equal(dayIn('0000-12-31T23:59:59Z', 'UTC'), '0000-12-31');
});

test('dayIn: a Date is read as an instant', () => {
  assert.equal(dayIn(new Date('2026-03-29T00:30:00Z'), 'Europe/Paris'), '2026-03-29');
  assert.equal(dayIn(new Date('2026-03-29T00:30:00Z'), 'UTC'), '2026-03-29');
  assert.equal(dayIn(new Date(Date.UTC(2026, 2, 29, 23, 59, 59)), 'America/Los_Angeles'), '2026-03-29');
  assert.equal(dayIn(new Date(Date.UTC(2026, 2, 30, 6, 0, 0)), 'America/Los_Angeles'), '2026-03-29');
});

test('dayIn: the day holds across a clock change', () => {
  // Europe/Paris goes to summer time at 02:00 on 2026-03-29: the 28th and the 29th are two days, whatever the hour
  assert.equal(dayIn('2026-03-28T22:59:59Z', 'Europe/Paris'), '2026-03-28');
  assert.equal(dayIn('2026-03-28T23:00:00Z', 'Europe/Paris'), '2026-03-29');
  assert.equal(dayIn('2026-03-29T21:59:59Z', 'Europe/Paris'), '2026-03-29');
  assert.equal(dayIn('2026-03-29T22:00:00Z', 'Europe/Paris'), '2026-03-30');
  // America/Los_Angeles goes back to standard time at 02:00 on 2026-11-01
  assert.equal(dayIn('2026-11-01T06:30:00Z', 'America/Los_Angeles'), '2026-10-31');
  assert.equal(dayIn('2026-11-01T07:30:00Z', 'America/Los_Angeles'), '2026-11-01');
  assert.equal(dayIn('2026-11-02T07:59:59Z', 'America/Los_Angeles'), '2026-11-01');
  assert.equal(dayIn('2026-11-02T08:00:00Z', 'America/Los_Angeles'), '2026-11-02');
});

test('dayIn: an unknown or missing zone counts as UTC', () => {
  const instant = '2026-03-29T23:30:00Z';
  assert.equal(dayIn(instant, 'Mars/Olympus'), '2026-03-29');
  assert.equal(dayIn(instant, 'Etc/GMT+3'), '2026-03-29');
  assert.equal(dayIn(instant, undefined), '2026-03-29');
  assert.equal(dayIn(instant, null), '2026-03-29');
  assert.equal(dayIn(instant, ''), '2026-03-29');
  assert.equal(dayIn(instant, '   '), '2026-03-29');
  assert.equal(dayIn('2026-03-30T00:30:00+02:00', 'Nowhere/Land'), '2026-03-29');
});

test('dayIn: an instant that cannot be read gives null', () => {
  const unreadable = [
    null, undefined, NaN, 42, {}, [], new Date(NaN), 'nope', '', '29/03/2026', '2026-02-30T10:00:00Z',
    '2026-03-29T10:00:00', '2026-03-29', '2026-3-1T10:00:00Z', '2026-03-29T10:00:00+', '2026-03-29T25:00:00Z',
    '2026-03-29T10:00:00+01:00x',
  ];
  for (const instant of unreadable) {
    assert.equal(dayIn(instant, 'Europe/Paris'), null, `instant=${JSON.stringify(String(instant))}`);
  }
  assert.equal(dayIn('2026-03-29T10:00:00Z', 'Mars/Olympus'), '2026-03-29');
  assert.equal(dayIn(' 2026-03-29T23:30:00Z ', 'UTC'), '2026-03-29');
});

test('both functions: the machine time zone changes nothing', () => {
  const script = `
    'use strict';
    const { computeStreaks, dayIn } = require(${JSON.stringify(MODULE)});
    const days = ['2026-03-31', '2026-03-28', '2026-03-29', '2026-03-30'];
    process.stdout.write(JSON.stringify({
      streaks: computeStreaks(days, '2026-03-31'),
      paris: dayIn('2026-03-28T23:30:00Z', 'Europe/Paris'),
      utc: dayIn('2026-03-28T23:30:00Z', 'UTC'),
      newYork: dayIn('2026-03-29T03:30:00Z', 'America/New_York'),
      unknown: dayIn('2026-03-28T23:30:00Z', 'Mars/Olympus'),
    }));
  `;
  const expected = JSON.stringify({
    streaks: { current_streak: 4, longest_streak: 4 },
    paris: '2026-03-29',
    utc: '2026-03-28',
    newYork: '2026-03-28',
    unknown: '2026-03-28',
  });
  for (const TZ of ['Europe/Paris', 'UTC', 'America/Los_Angeles', 'Pacific/Kiritimati', 'Asia/Kolkata']) {
    const out = execFileSync(process.execPath, ['-e', script], { env: { ...process.env, TZ }, encoding: 'utf8' });
    assert.equal(out, expected, `TZ=${TZ}`);
  }
});
