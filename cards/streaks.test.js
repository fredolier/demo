'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { computeStreaks, dayIn } = require('./streaks.js');

test('empty', () => {
  assert.deepStrictEqual(computeStreaks([], '2026-01-10'), { current_streak: 0, longest_streak: 0 });
});
test('current ends today or yesterday, else 0', () => {
  assert.strictEqual(computeStreaks(['2026-01-09', '2026-01-10'], '2026-01-10').current_streak, 2);
  assert.strictEqual(computeStreaks(['2026-01-08', '2026-01-09'], '2026-01-10').current_streak, 2);
  const r = computeStreaks(['2026-01-07', '2026-01-08'], '2026-01-10');
  assert.deepStrictEqual(r, { current_streak: 0, longest_streak: 2 });
});
test('unordered, repeats, longest', () => {
  const r = computeStreaks(['2026-01-05', '2026-01-01', '2026-01-02', '2026-01-02', '2026-01-03', '2026-01-04'], '2026-02-01');
  assert.deepStrictEqual(r, { current_streak: 0, longest_streak: 5 });
});
test('invalid and future ignored', () => {
  const days = [null, 5, '2026-02-30', '2026-3-1', '', undefined, {}, '2026-01-10', '2026-01-11', '2026-01-12'];
  assert.deepStrictEqual(computeStreaks(days, '2026-01-10'), { current_streak: 1, longest_streak: 1 });
});
test('leap days', () => {
  assert.strictEqual(computeStreaks(['2024-02-28', '2024-02-29', '2024-03-01'], '2024-03-01').current_streak, 3);
  assert.strictEqual(computeStreaks(['2026-02-29'], '2026-03-01').longest_streak, 0);
});
test('input not mutated', () => {
  const d = ['2026-01-03', '2026-01-01'];
  computeStreaks(d, '2026-01-03');
  assert.deepStrictEqual(d, ['2026-01-03', '2026-01-01']);
});
test('DST days in a row', () => {
  const r = computeStreaks(['2026-03-28', '2026-03-29', '2026-03-30', '2026-03-31'], '2026-03-31');
  assert.strictEqual(r.current_streak, 4);
  assert.strictEqual(computeStreaks(['2026-10-24', '2026-10-25', '2026-10-26'], '2026-10-26').longest_streak, 3);
});
test('performance', () => {
  const days = [];
  for (let i = 0; i < 50000; i++) days.push(new Date(Date.UTC(1900, 0, 1 + (i * 7919) % 50000)).toISOString().slice(0, 10));
  const t0 = process.hrtime.bigint();
  computeStreaks(days, '2100-01-01');
  assert.ok(Number(process.hrtime.bigint() - t0) / 1e6 < 200);
});
test('dayIn', () => {
  assert.strictEqual(dayIn('2026-03-28T23:30:00Z', 'Europe/Paris'), '2026-03-29');
  assert.strictEqual(dayIn('2026-03-28T23:30:00Z', 'UTC'), '2026-03-28');
  assert.strictEqual(dayIn('2026-03-28T23:30:00-05:00', 'Asia/Tokyo'), '2026-03-29');
  assert.strictEqual(dayIn(new Date('2026-01-01T00:00:00Z'), 'America/New_York'), '2025-12-31');
  assert.strictEqual(dayIn('2026-03-28T23:30:00Z', 'Nope/Zone'), '2026-03-28');
  assert.strictEqual(dayIn('2026-03-28T23:30:00Z'), '2026-03-28');
  assert.strictEqual(dayIn('garbage', 'UTC'), null);
  assert.strictEqual(dayIn(new Date('x'), 'UTC'), null);
  assert.strictEqual(dayIn(null, 'UTC'), null);
});
