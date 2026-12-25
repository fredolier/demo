'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { computeStreaks, dayIn } = require('./streaks');

test('empty', () => {
  assert.deepStrictEqual(computeStreaks([], '2026-03-10'), { current_streak: 0, longest_streak: 0 });
});
test('current ends today or yesterday, else 0', () => {
  assert.strictEqual(computeStreaks(['2026-03-09', '2026-03-10', '2026-03-08'], '2026-03-10').current_streak, 3);
  assert.strictEqual(computeStreaks(['2026-03-08', '2026-03-09'], '2026-03-10').current_streak, 2);
  assert.strictEqual(computeStreaks(['2026-03-07'], '2026-03-10').current_streak, 0);
});
test('longest, unordered, repeats, input untouched', () => {
  const a = ['2026-01-05', '2026-01-01', '2026-01-02', '2026-01-02', '2026-01-03', '2026-03-10'];
  const copy = a.slice();
  assert.deepStrictEqual(computeStreaks(a, '2026-03-10'), { current_streak: 1, longest_streak: 3 });
  assert.deepStrictEqual(a, copy);
});
test('invalid and future days ignored', () => {
  const r = computeStreaks([null, 5, '2026-02-30', '2026-3-1', '', undefined, '2026-03-11', '2026-03-12', '2026-03-10'], '2026-03-10');
  assert.deepStrictEqual(r, { current_streak: 1, longest_streak: 1 });
});
test('leap day and month/year boundaries', () => {
  assert.strictEqual(computeStreaks(['2024-02-28', '2024-02-29', '2024-03-01'], '2024-03-01').longest_streak, 3);
  assert.strictEqual(computeStreaks(['2025-02-29'], '2025-03-01').longest_streak, 0);
  assert.strictEqual(computeStreaks(['2025-12-31', '2026-01-01'], '2026-01-01').current_streak, 2);
});
test('DST days are consecutive', () => {
  assert.strictEqual(computeStreaks(['2026-03-28', '2026-03-29', '2026-03-30', '2026-03-31'], '2026-03-31').current_streak, 4);
  assert.strictEqual(computeStreaks(['2026-10-24', '2026-10-25', '2026-10-26'], '2026-10-26').longest_streak, 3);
});
test('performance', () => {
  const days = [];
  for (let i = 0; i < 50000; i++) days.push(new Date(Date.UTC(1900, 0, 1 + i)).toISOString().slice(0, 10));
  days.reverse();
  const t0 = process.hrtime.bigint();
  const r = computeStreaks(days, '2100-01-01');
  assert.ok(Number(process.hrtime.bigint() - t0) / 1e6 < 200);
  assert.strictEqual(r.longest_streak, 50000);
});
test('dayIn', () => {
  assert.strictEqual(dayIn('2026-03-01T23:30:00Z', 'Asia/Tokyo'), '2026-03-02');
  assert.strictEqual(dayIn('2026-03-01T23:30:00-05:00', 'UTC'), '2026-03-02');
  assert.strictEqual(dayIn('2026-03-01T00:30:00+02:00', 'UTC'), '2026-02-28');
  assert.strictEqual(dayIn(new Date('2026-03-01T03:00:00Z'), 'America/New_York'), '2026-02-28');
  assert.strictEqual(dayIn(new Date('2026-03-01T23:30:00Z'), 'Nope/Zone'), '2026-03-01');
  assert.strictEqual(dayIn(new Date('2026-03-01T23:30:00Z')), '2026-03-01');
  assert.strictEqual(dayIn('garbage', 'UTC'), null);
  assert.strictEqual(dayIn(new Date('x'), 'UTC'), null);
  assert.strictEqual(dayIn(null, 'UTC'), null);
  assert.strictEqual(dayIn('2026-03-01T10:00:00', 'UTC'), null);
});
