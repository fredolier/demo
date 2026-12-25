'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { computeStreaks, dayIn } = require('./streaks.js');

const r = (c, l) => ({ current_streak: c, longest_streak: l });

test('empty', () => assert.deepStrictEqual(computeStreaks([], '2026-03-10'), r(0, 0)));
test('current ends today or yesterday', () => {
  assert.deepStrictEqual(computeStreaks(['2026-03-08', '2026-03-09', '2026-03-10'], '2026-03-10'), r(3, 3));
  assert.deepStrictEqual(computeStreaks(['2026-03-08', '2026-03-09'], '2026-03-10'), r(2, 2));
  assert.deepStrictEqual(computeStreaks(['2026-03-07', '2026-03-08'], '2026-03-10'), r(0, 2));
});
test('unordered, repeats, longest elsewhere', () => {
  const d = ['2026-03-10', '2026-01-02', '2026-01-01', '2026-01-03', '2026-01-02', '2026-01-04'];
  assert.deepStrictEqual(computeStreaks(d, '2026-03-10'), r(1, 4));
});
test('invalid and future ignored', () => {
  const d = [null, 5, '2026-02-30', '2026-3-1', '', undefined, '2026-03-11', '2026-03-10'];
  assert.deepStrictEqual(computeStreaks(d, '2026-03-10'), r(1, 1));
});
test('input not mutated', () => {
  const d = ['2026-03-10', '2026-03-09'];
  computeStreaks(d, '2026-03-10');
  assert.deepStrictEqual(d, ['2026-03-10', '2026-03-09']);
});
test('month/year/leap boundaries', () => {
  assert.deepStrictEqual(computeStreaks(['2024-02-28', '2024-02-29', '2024-03-01'], '2024-03-01'), r(3, 3));
  assert.deepStrictEqual(computeStreaks(['2025-12-31', '2026-01-01'], '2026-01-01'), r(2, 2));
  assert.deepStrictEqual(computeStreaks(['2024-02-28', '2024-03-01'], '2024-03-01'), r(1, 1));
});
test('DST days are consecutive', () => {
  assert.deepStrictEqual(
    computeStreaks(['2026-03-28', '2026-03-29', '2026-03-30', '2026-03-31'], '2026-03-31'), r(4, 4));
  assert.deepStrictEqual(
    computeStreaks(['2026-10-24', '2026-10-25', '2026-10-26'], '2026-10-26'), r(3, 3));
});
test('performance', () => {
  const days = [];
  for (let i = 0; i < 50000; i++) days.push(new Date(Date.UTC(1990, 0, 1 + (i * 7919) % 50000)).toISOString().slice(0, 10));
  const t = process.hrtime.bigint();
  computeStreaks(days, '2200-01-01');
  assert.ok(Number(process.hrtime.bigint() - t) / 1e6 < 200);
});
test('dayIn', () => {
  assert.strictEqual(dayIn(new Date('2026-03-28T23:30:00Z'), 'Europe/Paris'), '2026-03-29');
  assert.strictEqual(dayIn('2026-03-28T23:30:00Z', 'UTC'), '2026-03-28');
  assert.strictEqual(dayIn('2026-03-28T23:30:00-05:00', 'Asia/Tokyo'), '2026-03-29');
  assert.strictEqual(dayIn('2026-03-28T23:30:00+02:00'), '2026-03-28');
  assert.strictEqual(dayIn('2026-03-28T23:30:00Z', 'Nope/Zone'), '2026-03-28');
  assert.strictEqual(dayIn('2026-03-28T23:30:00Z', null), '2026-03-28');
  assert.strictEqual(dayIn('garbage', 'UTC'), null);
  assert.strictEqual(dayIn(new Date('x'), 'UTC'), null);
  assert.strictEqual(dayIn(undefined, 'UTC'), null);
});
