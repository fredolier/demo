// cards/streaks.js: the review streaks, and the day an instant falls on in a time zone.
// `node --test cards/*.test.js`, from the root of the project.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { computeStreaks, dayIn } = require('./streaks.js');

/** The "YYYY-MM-DD" of `count` days in a row, starting `from` days after 1970-01-01. */
function dayTexts(from, count) {
  const out = new Array(count), base = Date.UTC(1970, 0, 1);
  for (let i = 0; i < count; i++) out[i] = new Date(base + (from + i) * 86400000).toISOString().slice(0, 10);
  return out;
}

// ---- computeStreaks ----

test('no day at all gives 0 and 0', () => {
  assert.deepEqual(computeStreaks([], '2026-03-30'), { current_streak: 0, longest_streak: 0 });
  assert.deepEqual(computeStreaks(['', null, 7, {}, '2026-02-30', '2026-3-1'], '2026-03-30'), { current_streak: 0, longest_streak: 0 });
});

test('the current streak ends today', () => {
  const days = ['2026-03-27', '2026-03-28', '2026-03-29', '2026-03-30'];
  assert.deepEqual(computeStreaks(days, '2026-03-30'), { current_streak: 4, longest_streak: 4 });
});

test('the current streak ends yesterday while nothing was reviewed today', () => {
  const days = ['2026-03-27', '2026-03-28', '2026-03-29', '2026-03-30'];
  assert.deepEqual(computeStreaks(days, '2026-03-31'), { current_streak: 4, longest_streak: 4 });
});

test('a last review two days ago: no current streak, the longest stays', () => {
  const days = ['2026-03-27', '2026-03-28', '2026-03-29', '2026-03-30'];
  assert.deepEqual(computeStreaks(days, '2026-04-01'), { current_streak: 0, longest_streak: 4 });
  assert.deepEqual(computeStreaks(['2026-03-01'], '2026-03-30'), { current_streak: 0, longest_streak: 1 });
});

test('the longest run can be an earlier one, and today alone still counts 1', () => {
  const days = ['2026-01-01', '2026-01-02', '2026-01-03', '2026-01-04', '2026-01-05', '2026-03-29', '2026-03-30'];
  assert.deepEqual(computeStreaks(days, '2026-03-30'), { current_streak: 2, longest_streak: 5 });
  assert.deepEqual(computeStreaks(days, '2026-04-02'), { current_streak: 0, longest_streak: 5 });
  assert.deepEqual(computeStreaks(['2026-03-30'], '2026-03-30'), { current_streak: 1, longest_streak: 1 });
});

test('any order and repeats give the same answer', () => {
  const days = ['2026-03-29', '2026-03-27', '2026-03-30', '2026-03-28', '2026-03-28', '2026-03-29', '2026-03-27'];
  assert.deepEqual(computeStreaks(days, '2026-03-30'), { current_streak: 4, longest_streak: 4 });
});

test('days after today are ignored for both streaks', () => {
  const days = ['2026-03-29', '2026-03-30', '2026-03-31', '2026-04-01', '2026-04-02', '2026-04-03'];
  assert.deepEqual(computeStreaks(days, '2026-03-30'), { current_streak: 2, longest_streak: 2 });
  assert.deepEqual(computeStreaks(['2026-04-10', '2026-04-11'], '2026-03-30'), { current_streak: 0, longest_streak: 0 });
});

test('what is not a real day is ignored, for both streaks', () => {
  const bad = [null, undefined, 42, {}, [], '', ' ', '2026-02-30', '2026-3-1', '2026-13-01', '2026-00-10',
    '2026-04-31', ' 2026-03-29 ', '2026/03/29', '29-03-2026', '2026-03-29T00:00:00Z', '2026-02-29'];
  const days = ['2026-03-28', ...bad, '2026-03-29', '2026-03-29', ...bad, '2026-03-30', ...bad];
  assert.deepEqual(computeStreaks(days, '2026-03-30'), { current_streak: 3, longest_streak: 3 });
  // a broken day between two real ones does not join nor break a run
  assert.deepEqual(computeStreaks(['2026-03-28', '2026-02-30', '2026-03-30'], '2026-03-30'), { current_streak: 1, longest_streak: 1 });
});

test('a leap day joins, and without it the 28th and the 1st are two days apart', () => {
  assert.deepEqual(computeStreaks(['2028-02-28', '2028-02-29', '2028-03-01'], '2028-03-01'), { current_streak: 3, longest_streak: 3 });
  assert.deepEqual(computeStreaks(['2028-02-28', '2028-03-01'], '2028-03-01'), { current_streak: 1, longest_streak: 1 });
  assert.deepEqual(computeStreaks(['2026-02-28', '2026-03-01'], '2026-03-01'), { current_streak: 2, longest_streak: 2 });
});

test('month and year ends are ordinary neighbours; 31st of a short month is not a day', () => {
  assert.deepEqual(computeStreaks(['2026-04-29', '2026-04-30', '2026-05-01'], '2026-05-01'), { current_streak: 3, longest_streak: 3 });
  assert.deepEqual(computeStreaks(['2025-12-30', '2025-12-31', '2026-01-01'], '2026-01-01'), { current_streak: 3, longest_streak: 3 });
  assert.deepEqual(computeStreaks(['2026-04-30', '2026-04-31', '2026-05-01'], '2026-05-01'), { current_streak: 2, longest_streak: 2 });
});

test('the array given is not changed', () => {
  const days = Object.freeze(['2026-03-30', '2026-03-28', '2026-03-30', 'nope', '2026-03-29']);
  const before = [...days];
  assert.deepEqual(computeStreaks(days, '2026-03-30'), { current_streak: 3, longest_streak: 3 });
  assert.deepEqual(days, before);
});

test('a today that is not a real day names no reference day', () => {
  const days = ['2026-03-29', '2026-03-30'];
  for (const today of [null, undefined, 20260330, '', '2026-02-30', '2026-3-30', '2026-03-30T00:00:00Z']) {
    assert.deepEqual(computeStreaks(days, today), { current_streak: 0, longest_streak: 0 }, `today ${String(today)}`);
  }
});

test('50 000 days in under 200 ms', () => {
  const days = dayTexts(20000, 50000).reverse(); // newest first: any order
  const last = dayTexts(69999, 1)[0];
  const started = process.hrtime.bigint();
  const got = computeStreaks(days, last);
  const ms = Number(process.hrtime.bigint() - started) / 1e6;
  assert.deepEqual(got, { current_streak: 50000, longest_streak: 50000 });
  assert.ok(ms < 200, `50 000 days took ${ms.toFixed(1)} ms`);
});

// ---- dayIn ----

test('the day an instant falls on in a zone', () => {
  assert.equal(dayIn('2026-03-29T00:30:00Z', 'Europe/Paris'), '2026-03-29');
  assert.equal(dayIn('2026-03-29T02:00:00Z', 'America/New_York'), '2026-03-28');
  assert.equal(dayIn('2026-03-29T23:30:00Z', 'Pacific/Kiritimati'), '2026-03-30');
  assert.equal(dayIn('2026-03-29T12:00:00Z', 'Asia/Tokyo'), '2026-03-29');
  assert.equal(dayIn(new Date(Date.UTC(2026, 2, 29, 12, 0, 0)), 'Asia/Tokyo'), '2026-03-29');
  assert.equal(dayIn(new Date('2026-03-29T12:00:00+02:00'), 'Europe/Paris'), '2026-03-29');
});

test('an ISO string carries its offset or its Z', () => {
  assert.equal(dayIn('2026-03-29T00:30:00+01:00', 'UTC'), '2026-03-28'); // 23:30 UTC the day before
  assert.equal(dayIn('2026-03-29T00:30:00+0100', 'UTC'), '2026-03-28'); // the same without the colon
  assert.equal(dayIn('2026-03-28T23:30:00-05:00', 'UTC'), '2026-03-29'); // -05:00 is five hours ahead of UTC
  assert.equal(dayIn('2026-03-29T00:30:00+01:00', 'Europe/Paris'), '2026-03-29');
  assert.equal(dayIn('2026-03-29T23:59:59.999Z', 'UTC'), '2026-03-29');
  assert.equal(dayIn('2026-03-29T23:59:59.999999Z', 'Europe/Paris'), '2026-03-30');
  assert.equal(dayIn('2026-03-29T12:00Z', 'UTC'), '2026-03-29'); // no seconds
  assert.equal(dayIn('2026-03-29t12:00:00z', 'UTC'), '2026-03-29'); // lower case
});

test('a date alone is midnight UTC', () => {
  assert.equal(dayIn('2026-03-29', 'UTC'), '2026-03-29');
  assert.equal(dayIn('2026-03-29', 'Europe/Paris'), '2026-03-29');
  assert.equal(dayIn('2026-03-29', 'America/New_York'), '2026-03-28'); // still the 28th there
});

test('the clock changes of Europe/Paris: 2026-03-28, 29, 30 and 31 are four days in a row', () => {
  // 23:30 UTC each evening: 00:30 in Paris the next day, through the spring change of 2026-03-29
  const instants = ['2026-03-27T23:30:00Z', '2026-03-28T23:30:00Z', '2026-03-29T23:30:00Z', '2026-03-30T23:30:00Z'];
  const days = instants.map(i => dayIn(i, 'Europe/Paris'));
  assert.deepEqual(days, ['2026-03-28', '2026-03-29', '2026-03-30', '2026-03-31']);
  assert.deepEqual(computeStreaks(days, '2026-03-31'), { current_streak: 4, longest_streak: 4 });
  // the 29th in Paris has 23 hours: 00:59 UTC is 01:59 CET, 01:30 UTC is 03:30 CEST, both on the 29th
  assert.equal(dayIn('2026-03-29T00:59:00Z', 'Europe/Paris'), '2026-03-29');
  assert.equal(dayIn('2026-03-29T01:30:00Z', 'Europe/Paris'), '2026-03-29');
});

test('the autumn clock change repeats an hour without changing the day', () => {
  // 2026-10-25 03:00 CEST becomes 02:00 CET: 00:30 UTC is 02:30 CEST, 01:30 UTC is 02:30 CET
  assert.equal(dayIn('2026-10-24T22:30:00Z', 'Europe/Paris'), '2026-10-25');
  assert.equal(dayIn('2026-10-25T00:30:00Z', 'Europe/Paris'), '2026-10-25');
  assert.equal(dayIn('2026-10-25T01:30:00Z', 'Europe/Paris'), '2026-10-25');
  assert.equal(dayIn('2026-10-25T23:30:00Z', 'Europe/Paris'), '2026-10-26');
  assert.deepEqual(computeStreaks(['2026-10-25', dayIn('2026-10-25T23:30:00Z', 'Europe/Paris')], '2026-10-26'),
    { current_streak: 2, longest_streak: 2 });
});

test('a missing, empty or unknown zone counts as UTC', () => {
  const instant = '2026-03-29T23:30:00Z';
  assert.equal(dayIn(instant, 'UTC'), '2026-03-29');
  assert.equal(dayIn(instant), '2026-03-29');
  assert.equal(dayIn(instant, undefined), '2026-03-29');
  assert.equal(dayIn(instant, null), '2026-03-29');
  assert.equal(dayIn(instant, ''), '2026-03-29');
  assert.equal(dayIn(instant, '   '), '2026-03-29');
  assert.equal(dayIn(instant, 'Mars/Olympus'), '2026-03-29');
  assert.equal(dayIn('2026-03-29T23:30:00Z', 'Europe/Paris'), '2026-03-30');
  assert.equal(dayIn(instant, 42), '2026-03-29');
});

test('an instant that cannot be read gives null', () => {
  const bad = [null, undefined, 42, 1774742400000, {}, [], true, '', ' ', 'not a date', '2026-02-30T00:00:00Z',
    '2026-3-1T00:00:00Z', '2026-03-29T25:00:00Z', '2026-03-29T12:60:00Z', '2026-03-29T12:00:60Z',
    '2026-03-29T12:00:00+25:00', '2026-03-29T12:00:00+01:60', '2026-03-29T12:00:00', '2026-03-29T12:00',
    '2026-03-29 12:00:00', '29/03/2026', new Date(NaN), '9999-12-31T23:59:59-01:00', '0000-01-01T00:00:00+01:00'];
  for (const instant of bad) assert.equal(dayIn(instant, 'UTC'), null, `instant ${String(instant)}`);
});

test('a day is named with four digits, from 0001 to 9999', () => {
  assert.equal(dayIn('0001-01-01T12:00:00Z', 'UTC'), '0001-01-01');
  assert.equal(dayIn('0001-01-01T12:00:00Z', 'America/New_York'), '0001-01-01');
  assert.equal(dayIn('9999-12-31T23:59:59Z', 'UTC'), '9999-12-31');
  assert.equal(dayIn('0001-01-01T00:00:00Z', 'UTC'), '0001-01-01');
  // the year 0000 cannot be written with four digits without an era, nor can anything outside 0001 to 9999
  assert.equal(dayIn('0001-01-01T00:00:00Z', 'America/New_York'), null); // still 0000-12-31 there
  assert.equal(dayIn('0000-12-31T23:59:59Z', 'UTC'), null);
  assert.equal(dayIn('0000-01-01T00:00:00Z', 'UTC'), null);
  assert.equal(dayIn('10000-01-01T00:00:00Z', 'UTC'), null);
  assert.equal(dayIn(new Date(8.64e15), 'UTC'), null); // the largest instant a Date holds
  assert.equal(dayIn(new Date(253402300800000), 'UTC'), null); // 10000-01-01T00:00:00Z
  assert.equal(dayIn(new Date(-62135596800001), 'UTC'), null); // the millisecond before 0001-01-01T00:00:00Z
});

test('the machine time zone changes nothing', () => {
  const seek = path.join(__dirname, 'streaks.js');
  const script = `
    const { computeStreaks, dayIn } = require(${JSON.stringify(seek)});
    const instants = ['2026-03-27T23:30:00Z', '2026-03-28T23:30:00Z', '2026-03-29T23:30:00Z', '2026-03-30T23:30:00Z'];
    const days = instants.map(i => dayIn(i, 'Europe/Paris'));
    console.log(JSON.stringify([days, computeStreaks(days, '2026-03-31'),
      dayIn(new Date('2026-03-29T12:00:00+02:00'), 'Europe/Paris'), dayIn('2026-03-29T23:30:00Z'),
      computeStreaks(['2026-03-29', '2026-03-30'], '2026-03-30')]));`;
  const wanted = JSON.stringify([['2026-03-28', '2026-03-29', '2026-03-30', '2026-03-31'],
    { current_streak: 4, longest_streak: 4 }, '2026-03-29', '2026-03-29', { current_streak: 2, longest_streak: 2 }]);
  for (const TZ of ['UTC', 'Europe/Paris', 'Pacific/Kiritimati', 'America/Los_Angeles', 'Australia/Lord_Howe']) {
    const out = execFileSync(process.execPath, ['-e', script], { env: { ...process.env, TZ }, encoding: 'utf8' }).trim();
    assert.equal(out, wanted, `TZ=${TZ}`);
  }
});

test('20 000 instants read in a zone stay quick', () => {
  const base = Date.parse('2026-01-01T00:00:00Z');
  const instants = new Array(20000);
  for (let i = 0; i < instants.length; i++) instants[i] = new Date(base + i * 3600000).toISOString();
  const started = process.hrtime.bigint();
  let seen = 0;
  for (const instant of instants) seen += dayIn(instant, 'Europe/Paris').length;
  const ms = Number(process.hrtime.bigint() - started) / 1e6;
  assert.equal(seen, instants.length * 10);
  assert.ok(ms < 500, `20 000 dayIn took ${ms.toFixed(1)} ms`);
});
