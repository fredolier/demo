'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { performance } = require('node:perf_hooks');
const { computeStreaks, dayIn } = require('./streaks');

test('computeStreaks returns zero when there is no usable day', () => {
  assert.deepEqual(computeStreaks([], '2026-03-31'), { current_streak: 0, longest_streak: 0 });
  assert.deepEqual(
    computeStreaks([null, 42, '', '2026-02-30', '2026-3-1', '2026-04-01'], '2026-03-31'),
    { current_streak: 0, longest_streak: 0 },
  );
});

test('computeStreaks sorts and deduplicates without changing its input', () => {
  const days = ['2026-03-30', '2026-03-28', '2026-03-31', '2026-03-29', '2026-03-28'];
  const original = days.slice();
  assert.deepEqual(computeStreaks(days, '2026-03-31'), { current_streak: 4, longest_streak: 4 });
  assert.deepEqual(days, original);
});

test('computeStreaks ends the current streak yesterday when today is missing', () => {
  const days = [
    '2026-03-01', '2026-03-02', '2026-03-03', '2026-03-04', '2026-03-05',
    '2026-03-28', '2026-03-29', '2026-03-30',
  ];
  assert.deepEqual(computeStreaks(days, '2026-03-31'), { current_streak: 3, longest_streak: 5 });
});

test('computeStreaks has no current streak when neither today nor yesterday was reviewed', () => {
  const days = ['2026-03-01', '2026-03-02', '2026-03-03', '2026-03-28'];
  assert.deepEqual(computeStreaks(days, '2026-03-31'), { current_streak: 0, longest_streak: 3 });
});

test('computeStreaks starts a new current streak when only today was reviewed', () => {
  const days = ['2026-03-01', '2026-03-02', '2026-03-03', '2026-03-31'];
  assert.deepEqual(computeStreaks(days, '2026-03-31'), { current_streak: 1, longest_streak: 3 });
});

test('computeStreaks accepts real leap days and rejects impossible dates', () => {
  const days = [
    '2024-02-28', '2024-02-29', '2024-03-01',
    '2023-02-29', '2026-02-29', '2026-04-31',
  ];
  assert.deepEqual(computeStreaks(days, '2026-03-31'), { current_streak: 0, longest_streak: 3 });
});

test('computeStreaks ignores future days for both streaks', () => {
  const days = ['2026-03-30', '2026-04-01', '2026-04-02'];
  assert.deepEqual(computeStreaks(days, '2026-03-31'), { current_streak: 1, longest_streak: 1 });
});

test('computeStreaks crosses month, year, and DST boundaries as calendar days', () => {
  assert.deepEqual(
    computeStreaks(['2025-12-30', '2025-12-31', '2026-01-01', '2026-01-02'], '2026-01-02'),
    { current_streak: 4, longest_streak: 4 },
  );
  assert.deepEqual(
    computeStreaks(['2026-03-28', '2026-03-29', '2026-03-30', '2026-03-31'], '2026-03-31'),
    { current_streak: 4, longest_streak: 4 },
  );
});

test('computeStreaks handles 50,000 days in under 200 ms', () => {
  const dayCount = 50000;
  const dayMilliseconds = 24 * 60 * 60 * 1000;
  const timeLimit = 200;
  const end = Date.UTC(2026, 2, 31);
  const days = [];
  for (let index = 0; index < dayCount; index += 1) {
    days.push(new Date(end - index * dayMilliseconds).toISOString().slice(0, 10));
  }

  const started = performance.now();
  const result = computeStreaks(days, '2026-03-31');
  const elapsed = performance.now() - started;
  assert.deepEqual(result, { current_streak: dayCount, longest_streak: dayCount });
  assert.ok(elapsed < timeLimit, `50,000 days took ${elapsed.toFixed(1)} ms`);
});

test('dayIn uses UTC when the zone is missing or unknown', () => {
  const instant = '2026-01-01T00:30:00Z';
  assert.equal(dayIn(instant), '2026-01-01');
  assert.equal(dayIn(instant, null), '2026-01-01');
  assert.equal(dayIn(instant, 'Not/A_Zone'), '2026-01-01');
});

test('dayIn reads the instant offset before applying the requested zone', () => {
  const instant = '2026-01-01T00:30:00+02:00';
  assert.equal(dayIn(instant, 'UTC'), '2025-12-31');
  assert.equal(dayIn(instant, 'Europe/Paris'), '2025-12-31');
  assert.equal(dayIn(instant, 'Asia/Tokyo'), '2026-01-01');
  assert.equal(dayIn('2026-01-01T00:30:00Z', 'America/New_York'), '2025-12-31');
});

test('dayIn follows IANA zone clock changes', () => {
  assert.equal(dayIn('2026-03-28T23:30:00Z', 'Europe/Paris'), '2026-03-29');
  assert.equal(dayIn('2026-03-29T23:30:00Z', 'Europe/Paris'), '2026-03-30');
  assert.equal(dayIn(new Date('2026-03-29T23:30:00Z'), 'Europe/Paris'), '2026-03-30');
  assert.equal(dayIn('2026-10-25T00:30:00Z', 'Europe/Paris'), '2026-10-25');
  assert.equal(dayIn('2026-10-25T23:30:00Z', 'Europe/Paris'), '2026-10-26');
});

test('dayIn returns null for an unreadable instant', () => {
  assert.equal(dayIn(new Date(NaN), 'UTC'), null);
  assert.equal(dayIn('not-a-date', 'UTC'), null);
  assert.equal(dayIn('2026-02-30T00:00:00Z', 'UTC'), null);
  assert.equal(dayIn('2026-03-29T02:30:00', 'Europe/Paris'), null);
  assert.equal(dayIn(null, 'UTC'), null);
  assert.equal(dayIn(0, 'UTC'), null);
});
