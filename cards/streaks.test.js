// Review streaks (cards/streaks.js): runs of days, and the day an instant falls on in a time zone.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const { computeStreaks, dayIn } = require('./streaks.js');

test('computeStreaks: current and longest, in any order and with repeats', () => {
  const days = ['2026-03-10', '2026-03-08', '2026-03-09', '2026-03-10', '2026-03-01', '2026-03-02', '2026-03-03'];
  const copy = days.slice();
  assert.deepEqual(computeStreaks(days, '2026-03-10'), { current_streak: 3, longest_streak: 3 });
  assert.deepEqual(days, copy, 'the array given is not changed');
  assert.deepEqual(computeStreaks(days, '2026-03-11'), { current_streak: 3, longest_streak: 3 }, 'yesterday ends the current streak');
  assert.deepEqual(computeStreaks(days, '2026-03-12'), { current_streak: 0, longest_streak: 3 }, 'a missed day breaks it');
});

test('computeStreaks: the longest may be older than the current one', () => {
  const days = ['2026-01-01', '2026-01-02', '2026-01-03', '2026-01-04', '2026-01-05', '2026-03-09', '2026-03-10'];
  assert.deepEqual(computeStreaks(days, '2026-03-10'), { current_streak: 2, longest_streak: 5 });
  assert.deepEqual(computeStreaks(['2026-03-10'], '2026-03-10'), { current_streak: 1, longest_streak: 1 });
});

test('computeStreaks: nothing kept means 0 and 0', () => {
  assert.deepEqual(computeStreaks([], '2026-03-10'), { current_streak: 0, longest_streak: 0 });
});

test('computeStreaks: what is not a real day is ignored for both', () => {
  const bad = [null, undefined, 42, {}, '', '2026-02-30', '2026-3-1', '2026-02-29', '2026-13-01', '2026-04-31', '2026-00-10', '10/03/2026', '2026-03-10T00:00:00Z'];
  const days = ['2026-03-08', ...bad, '2026-03-09', '2026-03-10', '2026-03-12'];
  assert.deepEqual(computeStreaks(days, '2026-03-10'), { current_streak: 3, longest_streak: 3 });
  assert.deepEqual(computeStreaks(bad, '2026-03-10'), { current_streak: 0, longest_streak: 0 });
});

test('computeStreaks: a day after today is ignored, even for the longest', () => {
  const days = ['2026-03-10', '2026-03-11', '2026-03-12', '2026-03-13', '2026-03-14'];
  assert.deepEqual(computeStreaks(days, '2026-03-10'), { current_streak: 1, longest_streak: 1 });
  assert.deepEqual(computeStreaks(['2026-03-10', '2026-03-12'], '2026-03-10'), { current_streak: 1, longest_streak: 1 });
});

test('computeStreaks: leap day and turn of the year are real consecutive days', () => {
  assert.deepEqual(computeStreaks(['2024-02-28', '2024-02-29', '2024-03-01'], '2024-03-01'), { current_streak: 3, longest_streak: 3 });
  assert.deepEqual(computeStreaks(['2025-12-30', '2025-12-31', '2026-01-01', '2026-01-02'], '2026-01-02'), { current_streak: 4, longest_streak: 4 });
});

test('computeStreaks: with TZ=Europe/Paris, 28 to 31 March 2026 are four days in a row', () => {
  const script = `
    const { computeStreaks } = require(${JSON.stringify(path.join(__dirname, 'streaks.js'))});
    process.stdout.write(JSON.stringify(computeStreaks(['2026-03-28', '2026-03-29', '2026-03-30', '2026-03-31'], '2026-03-31')));
  `;
  for (const tz of ['UTC', 'Europe/Paris', 'America/New_York', 'Pacific/Auckland']) {
    const out = execFileSync(process.execPath, ['-e', script], { env: { ...process.env, TZ: tz }, encoding: 'utf8' });
    assert.deepEqual(JSON.parse(out), { current_streak: 4, longest_streak: 4 }, `TZ=${tz}`);
  }
});

test('computeStreaks: 50,000 days in under 200 ms', () => {
  const days = [];
  const base = Date.UTC(1900, 0, 1);
  for (let i = 0; i < 50000; i++) {
    const g = new Date(base + i * 86400000 * (i % 7 === 0 ? 2 : 1));
    days.push(g.toISOString().slice(0, 10));
    if (i % 5 === 0) days.push(days[days.length - 1]);
  }
  // The input may hold duplicates and days after today; keep today's streak meaningful.
  const today = days[days.length - 1];
  let best = Infinity;
  for (let run = 0; run < 2; run++) {
    const t0 = process.hrtime.bigint();
    const res = computeStreaks(days, today);
    const elapsed = Number(process.hrtime.bigint() - t0) / 1e6;
    if (elapsed < best) best = elapsed;
    assert.ok(res.current_streak >= 1 && res.longest_streak >= res.current_streak);
  }
  assert.ok(best < 200, `took ${best.toFixed(1)} ms`);
});

test('dayIn: a Date or an ISO string falls on its day in the zone asked', () => {
  assert.equal(dayIn(new Date(Date.UTC(2026, 2, 28, 23, 30)), 'Europe/Paris'), '2026-03-29');
  assert.equal(dayIn('2026-03-28T23:30:00Z', 'Europe/Paris'), '2026-03-29');
  assert.equal(dayIn('2026-03-28T22:59:59Z', 'Europe/Paris'), '2026-03-28');
  assert.equal(dayIn('2026-03-28T23:30:00+01:00', 'UTC'), '2026-03-28');
  assert.equal(dayIn('2026-03-29T00:30:00+01:00', 'UTC'), '2026-03-28');
  assert.equal(dayIn('2026-03-28T20:00:00-05:00', 'America/New_York'), '2026-03-28');
  assert.equal(dayIn('2026-03-28T20:00:00-05:00', 'UTC'), '2026-03-29');
  assert.equal(dayIn('2026-03-29T04:00:00Z', 'America/New_York'), '2026-03-29');
  assert.equal(dayIn('2026-03-29T03:59:59Z', 'America/New_York'), '2026-03-28');
  assert.equal(dayIn('2026-03-29T10:00:00.500+02:00', 'Asia/Tokyo'), '2026-03-29');
});

test('dayIn: the days around a clock change keep their names', () => {
  // Spring forward in Paris on 2026-03-29 (02:00 -> 03:00) and fall back on 2026-10-25.
  assert.equal(dayIn('2026-03-28T23:30:00Z', 'Europe/Paris'), '2026-03-29');
  assert.equal(dayIn('2026-03-29T00:59:00Z', 'Europe/Paris'), '2026-03-29');
  assert.equal(dayIn('2026-03-29T01:00:00Z', 'Europe/Paris'), '2026-03-29');
  assert.equal(dayIn('2026-03-29T21:59:59Z', 'Europe/Paris'), '2026-03-29');
  assert.equal(dayIn('2026-03-29T22:00:00Z', 'Europe/Paris'), '2026-03-30');
  assert.equal(dayIn('2026-10-24T22:30:00Z', 'Europe/Paris'), '2026-10-25');
  assert.equal(dayIn('2026-10-25T01:30:00Z', 'Europe/Paris'), '2026-10-25');
  assert.equal(dayIn('2026-10-25T23:30:00Z', 'Europe/Paris'), '2026-10-26');
});

test('dayIn: an unknown or missing zone counts as UTC', () => {
  const instant = '2026-03-28T23:30:00Z';
  assert.equal(dayIn(instant, 'UTC'), '2026-03-28');
  assert.equal(dayIn(instant, 'Not/AZone'), '2026-03-28');
  assert.equal(dayIn(instant, ''), '2026-03-28');
  assert.equal(dayIn(instant), '2026-03-28');
  assert.equal(dayIn(instant, null), '2026-03-28');
});

test('dayIn: an instant that cannot be read gives null', () => {
  for (const bad of ['', 'not a date', '2026-02-30T10:00:00Z', '2026-13-01T00:00:00Z', '2026-03-29T25:00:00Z', '29/03/2026', null, undefined, 42, {}, [], new Date(NaN)]) {
    assert.equal(dayIn(bad, 'Europe/Paris'), null);
  }
});

test('dayIn: the machine time zone has no say', () => {
  const script = `
    const { dayIn } = require(${JSON.stringify(path.join(__dirname, 'streaks.js'))});
    const out = [
      dayIn('2026-03-28T23:30:00Z', 'Europe/Paris'),
      dayIn('2026-03-28T23:30:00Z', 'UTC'),
      dayIn('2026-03-29T04:00:00Z', 'America/New_York'),
      dayIn(new Date(Date.UTC(2026, 2, 29, 12, 0)), 'Pacific/Auckland'),
    ];
    process.stdout.write(JSON.stringify(out));
  `;
  for (const tz of ['UTC', 'Europe/Paris', 'America/Los_Angeles', 'Pacific/Auckland']) {
    const out = execFileSync(process.execPath, ['-e', script], { env: { ...process.env, TZ: tz }, encoding: 'utf8' });
    assert.deepEqual(JSON.parse(out), ['2026-03-29', '2026-03-28', '2026-03-29', '2026-03-30'], `TZ=${tz}`);
  }
});
