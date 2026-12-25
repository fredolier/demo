'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const { performance } = require('node:perf_hooks');
const { computeStreaks, dayIn } = require('./streaks');

test('no valid day gives two zero streaks', () => {
  const expected = { current_streak: 0, longest_streak: 0 };
  assert.deepEqual(computeStreaks([], '2026-03-31'), expected);
  assert.deepEqual(computeStreaks([null, 42, '', '2026-02-30', '2026-3-1'], '2026-03-31'), expected);
  assert.deepEqual(computeStreaks(['2026-04-01'], '2026-03-31'), expected);
  assert.deepEqual(computeStreaks(null, '2026-03-31'), expected);
  assert.deepEqual(computeStreaks(['2026-03-31'], '2026-02-30'), expected);
});

test('unordered repeated days give independent current and longest streaks', () => {
  const days = [
    '2026-03-31', '2026-03-20', '2026-03-29', '2026-03-22', '2026-03-30',
    '2026-03-21', '2026-03-24', '2026-03-23', '2026-03-29',
  ];
  const original = days.slice();
  assert.deepEqual(computeStreaks(days, '2026-03-31'), { current_streak: 3, longest_streak: 5 });
  assert.deepEqual(days, original);
});

test('the current streak can end yesterday, but not before yesterday', () => {
  assert.deepEqual(
    computeStreaks(['2026-03-28', '2026-03-29', '2026-03-30'], '2026-03-31'),
    { current_streak: 3, longest_streak: 3 },
  );
  assert.deepEqual(
    computeStreaks(['2026-03-28', '2026-03-29', '2026-03-30'], '2026-04-01'),
    { current_streak: 0, longest_streak: 3 },
  );
});

test('invalid and future days are ignored for both streaks', () => {
  const days = [
    '2026-03-29', null, '2026-03-30', '2026-02-30', '2026-3-31', 20260331,
    '2026-04-01', '2026-04-02', '2026-04-03', '',
  ];
  assert.deepEqual(computeStreaks(days, '2026-03-31'), { current_streak: 2, longest_streak: 2 });
});

test('calendar transitions include leap days and new years, not clock changes', () => {
  assert.deepEqual(
    computeStreaks(['2024-02-28', '2024-02-29', '2024-03-01'], '2024-03-01'),
    { current_streak: 3, longest_streak: 3 },
  );
  assert.deepEqual(
    computeStreaks(['2026-02-28', '2026-02-29', '2026-03-01'], '2026-03-01'),
    { current_streak: 2, longest_streak: 2 },
  );
  assert.deepEqual(
    computeStreaks(['2025-12-30', '2025-12-31', '2026-01-01'], '2026-01-01'),
    { current_streak: 3, longest_streak: 3 },
  );
  assert.deepEqual(
    computeStreaks(['2026-03-28', '2026-03-29', '2026-03-30', '2026-03-31'], '2026-03-31'),
    { current_streak: 4, longest_streak: 4 },
  );
});

test('dayIn converts instants across date boundaries in an IANA zone', () => {
  assert.equal(dayIn('2026-03-28T23:30:00Z', 'Europe/Paris'), '2026-03-29');
  assert.equal(dayIn('2026-03-29T22:30:00Z', 'Europe/Paris'), '2026-03-30');
  assert.equal(dayIn('2026-03-29T00:30:00+02:00', 'Europe/Paris'), '2026-03-28');
  assert.equal(dayIn('2026-03-29T00:30:00+02:00', 'UTC'), '2026-03-28');
  assert.equal(dayIn(new Date('2026-01-01T00:30:00Z'), 'America/New_York'), '2025-12-31');
  assert.equal(dayIn('2026-03-29T00:30Z', 'UTC'), '2026-03-29');
  assert.equal(dayIn('2026-03-29T00:30:00+0200', 'UTC'), '2026-03-28');
  assert.equal(dayIn('2026-03-29T24:00:00Z', 'UTC'), '2026-03-30');
});

test('dayIn uses UTC for a missing or unknown zone', () => {
  const instant = '2026-06-02T01:30:00Z';
  assert.equal(dayIn(instant), '2026-06-02');
  assert.equal(dayIn(instant, null), '2026-06-02');
  assert.equal(dayIn(instant, ''), '2026-06-02');
  assert.equal(dayIn(instant, 'Mars/Olympus'), '2026-06-02');
  assert.equal(dayIn(instant, 'America/New_York'), '2026-06-01');
  assert.equal(dayIn(new Date(instant)), '2026-06-02');
});

test('dayIn rejects instants that cannot be read unambiguously', () => {
  const invalid = [
    null, undefined, 42, {}, '', 'not-a-date', new Date(NaN),
    '2026-03-29', '2026-03-29T00:30:00',
    '2026-02-30T00:00:00Z', '2026-3-01T00:00:00Z',
    '2026-03-29T25:00:00Z', '2026-03-29T00:60:00Z',
    '2026-03-29T00:00:00+24:00',
  ];
  for (const instant of invalid) assert.equal(dayIn(instant, 'Europe/Paris'), null);
});

test('results do not depend on the machine time zone', () => {
  const modulePath = path.join(__dirname, 'streaks.js');
  const source = `
    const { computeStreaks, dayIn } = require(${JSON.stringify(modulePath)});
    const days = ['2026-03-28', '2026-03-29', '2026-03-30', '2026-03-31'];
    process.stdout.write(JSON.stringify({
      streaks: computeStreaks(days, '2026-03-31'),
      spring: dayIn('2026-03-28T23:30:00Z', 'Europe/Paris'),
      autumn: dayIn('2026-10-24T23:30:00Z', 'Europe/Paris'),
      utc: dayIn('2026-03-29T00:30:00Z'),
    }));
  `;
  const expected = {
    streaks: { current_streak: 4, longest_streak: 4 },
    spring: '2026-03-29',
    autumn: '2026-10-25',
    utc: '2026-03-29',
  };
  for (const TZ of ['UTC', 'Europe/Paris', 'America/New_York', 'Pacific/Auckland']) {
    const result = spawnSync(process.execPath, ['-e', source], {
      env: { ...process.env, TZ },
      encoding: 'utf8',
    });
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(JSON.parse(result.stdout), expected, TZ);
  }
});

test('50,000 days are counted in under 200 ms', () => {
  const count = 50000;
  const end = Date.UTC(2026, 2, 31);
  const days = new Array(count);
  for (let i = 0; i < count; i++) {
    days[i] = new Date(end - (count - 1 - i) * 86400000).toISOString().slice(0, 10);
  }
  days.reverse();
  const started = performance.now();
  const result = computeStreaks(days, '2026-03-31');
  const elapsed = performance.now() - started;
  assert.deepEqual(result, { current_streak: count, longest_streak: count });
  assert.ok(elapsed < 200, `50,000 days took ${elapsed.toFixed(1)} ms`);
});
