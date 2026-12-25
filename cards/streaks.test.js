'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { performance } = require('node:perf_hooks');
const { computeStreaks, dayIn } = require('./streaks');

const ZERO = { current_streak: 0, longest_streak: 0 };

test('computeStreaks returns zero when there is no usable day', () => {
  assert.deepEqual(computeStreaks([], '2026-03-31'), ZERO);
  assert.deepEqual(computeStreaks(null, '2026-03-31'), ZERO);
  assert.deepEqual(computeStreaks([
    null, 20260331, '', '2026-02-30', '2026-02-29', '2026-3-1', '2026-03-1',
    ' 2026-03-31', '2026-04-01'
  ], '2026-03-31'), ZERO);
  assert.deepEqual(computeStreaks(['2026-03-31'], '2026-02-30'), ZERO);
});

test('computeStreaks sorts and deduplicates without changing its input', () => {
  const days = [
    '2026-03-30', '2026-03-28', '2026-03-31', '2026-03-29',
    '2026-03-30', '2026-04-02', '2026-04-01', '2026-03-28'
  ];
  const original = days.slice();
  assert.deepEqual(computeStreaks(days, '2026-03-31'), {
    current_streak: 4,
    longest_streak: 4
  });
  assert.deepEqual(days, original);
});

test('computeStreaks ends the current streak today or yesterday only', () => {
  const days = ['2026-01-01', '2026-01-02', '2026-01-03', '2026-03-30', '2026-03-31'];
  assert.deepEqual(computeStreaks(days, '2026-03-31'), {
    current_streak: 2,
    longest_streak: 3
  });
  assert.deepEqual(computeStreaks(days, '2026-04-01'), {
    current_streak: 2,
    longest_streak: 3
  });
  assert.deepEqual(computeStreaks(days, '2026-04-02'), {
    current_streak: 0,
    longest_streak: 3
  });
  assert.deepEqual(computeStreaks(['2026-01-01', '2026-01-02', '2026-03-31'], '2026-03-31'), {
    current_streak: 1,
    longest_streak: 2
  });
});

test('computeStreaks follows leap days and year boundaries', () => {
  assert.deepEqual(computeStreaks(['2024-02-28', '2024-02-29', '2024-03-01'], '2024-03-01'), {
    current_streak: 3,
    longest_streak: 3
  });
  assert.deepEqual(computeStreaks(['2026-02-28', '2026-02-29', '2026-03-01'], '2026-03-01'), {
    current_streak: 2,
    longest_streak: 2
  });
  assert.deepEqual(computeStreaks(['2025-12-31', '2026-01-01'], '2026-01-01'), {
    current_streak: 2,
    longest_streak: 2
  });
});

test('computeStreaks counts four calendar days across the Paris clock change', () => {
  const previousZone = process.env.TZ;
  process.env.TZ = 'Europe/Paris';
  try {
    assert.deepEqual(computeStreaks([
      '2026-03-31', '2026-03-29', '2026-03-28', '2026-03-30'
    ], '2026-03-31'), { current_streak: 4, longest_streak: 4 });
  } finally {
    if (previousZone === undefined) delete process.env.TZ;
    else process.env.TZ = previousZone;
  }
});

test('computeStreaks handles 50,000 days in under 200 ms', () => {
  const start = Date.UTC(2026, 0, 1);
  const days = Array.from({ length: 50000 }, (_, index) =>
    new Date(start + index * 86400000).toISOString().slice(0, 10));
  const today = days[days.length - 1];
  days.reverse();

  const started = performance.now();
  const result = computeStreaks(days, today);
  const elapsed = performance.now() - started;

  assert.deepEqual(result, { current_streak: 50000, longest_streak: 50000 });
  assert.ok(elapsed < 200, `50,000 days took ${elapsed.toFixed(1)} ms`);
});

test('dayIn accepts Date objects and ISO strings with explicit offsets', () => {
  const instant = new Date('2026-03-28T23:30:00Z');
  assert.equal(dayIn(instant, 'Europe/Paris'), '2026-03-29');
  assert.equal(dayIn(instant.toISOString(), 'Europe/Paris'), '2026-03-29');
  assert.equal(dayIn('2026-03-28T23:30:00-02:00', 'UTC'), '2026-03-29');
  assert.equal(dayIn('2026-03-28T23:30:00-0200', 'UTC'), '2026-03-29');
});

test('dayIn uses the requested zone and falls back to UTC', () => {
  const instant = '2026-01-01T00:30:00Z';
  assert.equal(dayIn(instant, 'America/New_York'), '2025-12-31');
  assert.equal(dayIn(instant, 'Pacific/Kiritimati'), '2026-01-01');
  assert.equal(dayIn(instant), '2026-01-01');
  assert.equal(dayIn(instant, 'Not/A_Zone'), '2026-01-01');
  assert.equal(dayIn('2026-01-01T00:30:00+02:00'), '2025-12-31');
});

test('dayIn handles dates on both sides of Paris clock changes', () => {
  assert.equal(dayIn('2026-03-28T23:30:00Z', 'Europe/Paris'), '2026-03-29');
  assert.equal(dayIn('2026-03-29T22:30:00Z', 'Europe/Paris'), '2026-03-30');
  assert.equal(dayIn('2026-10-24T22:30:00Z', 'Europe/Paris'), '2026-10-25');
  assert.equal(dayIn('2026-10-25T23:30:00Z', 'Europe/Paris'), '2026-10-26');
});

test('dayIn returns null for unreadable instants', () => {
  assert.equal(dayIn(new Date(NaN), 'UTC'), null);
  assert.equal(dayIn(null, 'UTC'), null);
  assert.equal(dayIn(0, 'UTC'), null);
  assert.equal(dayIn('not-a-date', 'UTC'), null);
  assert.equal(dayIn('2026-03-29T00:30:00', 'UTC'), null);
  assert.equal(dayIn('2026-02-30T00:00:00Z', 'UTC'), null);
  assert.equal(dayIn('2026-03-29T25:00:00Z', 'UTC'), null);
  assert.equal(dayIn('2026-03-29T00:30:00+99:00', 'UTC'), null);
});

test('dayIn does not depend on the machine time zone', () => {
  const previousZone = process.env.TZ;
  process.env.TZ = 'America/New_York';
  try {
    assert.equal(dayIn('2026-03-28T23:30:00Z', 'Europe/Paris'), '2026-03-29');
    assert.equal(dayIn('2026-03-28T23:30:00Z'), '2026-03-28');
  } finally {
    if (previousZone === undefined) delete process.env.TZ;
    else process.env.TZ = previousZone;
  }
});
