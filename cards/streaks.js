/* Talixio — the review streaks of a learner (cards/streaks.js). CommonJS, no dependency, nothing global but module.exports.
 * - computeStreaks(days, today): { current_streak, longest_streak } from "YYYY-MM-DD" days (any order, repeats allowed).
 *   A streak is a run of consecutive calendar days: the current one ends today, or yesterday while nothing was
 *   reviewed today yet (otherwise 0), the longest one is the longest run of all. What is not a real day, and any day
 *   after today, is ignored for both. The array given is left as it was. A `today` that is not a real day names no
 *   reference day: 0 and 0.
 * - dayIn(instant, timeZone): the "YYYY-MM-DD" on which an instant (a Date, or an ISO string carrying its offset or
 *   Z) falls in that IANA zone; a missing, empty or unknown zone reads as UTC; an instant that cannot be read gives
 *   null. A day is named with four digits, from 0001 to 9999: an instant outside those years, or whose day in the
 *   zone falls in the year 0000, gives null.
 * The time zone of the machine and its clock changes never come into play: days are whole day numbers (civil
 * arithmetic) and the zone comes from Intl alone, which holds the clock changes.
 */
'use strict';

const DAY_MS = 86400000;
const ISO_DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
const ISO_INSTANT = /^(\d{4})-(\d{2})-(\d{2})(?:[Tt ](\d{2}):(\d{2})(?::(\d{2})(?:[.,](\d+))?)?([Zz]|[+-]\d{2}:?\d{2}))?$/;
const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const DATE_TAG = '[object Date]';
const DASHED_DAY = /^(-?\d{1,6})-(\d{2})-(\d{2})$/;
const FIRST_MS = civilDay(1, 1, 1) * DAY_MS; // 0001-01-01T00:00:00Z
const LAST_MS = civilDay(9999, 12, 31) * DAY_MS + DAY_MS - 1; // the last millisecond of 9999

const isLeap = y => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

/** The number of whole days from 1970-01-01 of a civil date, or null when that date does not exist. */
function civilDay(y, m, d) {
  if (m < 1 || m > 12 || d < 1 || d > (m === 2 && isLeap(y) ? 29 : MONTH_DAYS[m - 1])) return null;
  // days_from_civil (Hinnant): integer arithmetic, so no Date, no time zone and no clock change.
  const yy = m <= 2 ? y - 1 : y;
  const era = Math.floor(yy / 400), yoe = yy - era * 400;
  const doy = Math.floor((153 * (m + (m > 2 ? -3 : 9)) + 2) / 5) + d - 1;
  return era * 146097 + yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy - 719468;
}

/** The day number of a "YYYY-MM-DD" string, or null when it is not a real day. */
function dayNumber(value) {
  if (typeof value !== 'string') return null;
  const m = ISO_DAY.exec(value);
  return m ? civilDay(+m[1], +m[2], +m[3]) : null;
}

/**
 * The current and the longest run of consecutive days reviewed, as two whole numbers.
 * @param {string[]} days "YYYY-MM-DD" days, any order, with repeats
 * @param {string} today "YYYY-MM-DD"
 */
function computeStreaks(days, today) {
  const none = { current_streak: 0, longest_streak: 0 };
  const ref = dayNumber(today);
  if (ref === null) return none; // no reference day: neither streak can be told
  const seen = new Set();
  if (Array.isArray(days)) {
    for (const day of days) {
      const n = dayNumber(day);
      if (n !== null && n <= ref) seen.add(n); // a day after today counts for neither streak
    }
  }
  if (seen.size === 0) return none;
  const list = [...seen].sort((a, b) => a - b);
  let longest = 1, run = 1;
  for (let i = 1; i < list.length; i++) {
    run = list[i] === list[i - 1] + 1 ? run + 1 : 1;
    if (run > longest) longest = run;
  }
  // the current one ends today, or yesterday while today is still empty
  let current = 0;
  const last = list[list.length - 1];
  if (last === ref || last === ref - 1) {
    current = 1;
    for (let i = list.length - 2; i >= 0 && list[i] === last - (list.length - 1 - i); i--) current++;
  }
  return { current_streak: current, longest_streak: longest };
}

/** Milliseconds since 1970-01-01T00:00:00Z of the instant given, or null when it cannot be read. */
function epochMs(instant) {
  if (instant instanceof Date || Object.prototype.toString.call(instant) === DATE_TAG) {
    let t;
    try { t = Date.prototype.getTime.call(instant); } catch (e) { return null; } // a borrowed tag is not a Date
    return Number.isFinite(t) ? t : null;
  }
  if (typeof instant !== 'string') return null;
  const m = ISO_INSTANT.exec(instant);
  if (!m) return null;
  const day = civilDay(+m[1], +m[2], +m[3]);
  if (day === null) return null;
  let t = day * DAY_MS;
  if (m[4] === undefined) return t; // a date alone: midnight UTC, as ECMAScript reads it
  const h = +m[4], mi = +m[5], s = m[6] === undefined ? 0 : +m[6];
  if (h > 23 || mi > 59 || s > 59) return null;
  t += h * 3600000 + mi * 60000 + s * 1000;
  if (m[7] !== undefined) t += Number('0.' + m[7]) * 1000;
  if (m[8] !== 'Z' && m[8] !== 'z') {
    const sign = m[8][0] === '-' ? -1 : 1, digits = m[8].slice(1).replace(':', '');
    const oh = +digits.slice(0, 2), om = +digits.slice(2, 4);
    if (oh > 23 || om > 59) return null;
    t -= sign * (oh * 3600000 + om * 60000); // +01:00: the local time is one hour ahead of UTC
  }
  return t;
}

const year4 = y => (y < 0 ? '-' + String(-y).padStart(4, '0') : String(y).padStart(4, '0'));

/**
 * The day "YYYY-MM-DD" those fields name, or null when they name a day four digits cannot write: the year 0000
 * (Intl writes it as 1 BC without saying so) or a day more than one away from UTC, which no zone can produce.
 */
function nameDay(t, y, mo, d) {
  const n = civilDay(y, mo, d);
  if (n === null || y < 1 || Math.abs(n - Math.floor(t / DAY_MS)) > 1) return null;
  return year4(y) + '-' + String(mo).padStart(2, '0') + '-' + String(d).padStart(2, '0');
}

/** How to read the day of an instant in a zone this runtime knows. en-CA writes it YYYY-MM-DD in one call. */
function makeReader(zone) {
  const opts = { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' };
  const dashed = new Intl.DateTimeFormat('en-CA', opts);
  if (DASHED_DAY.test(dashed.format(0))) {
    return t => {
      const m = DASHED_DAY.exec(dashed.format(t));
      return nameDay(t, +m[1], +m[2], +m[3]);
    };
  }
  // other language data: the three fields themselves
  const fields = new Intl.DateTimeFormat('en-US', opts);
  return t => {
    const got = {};
    for (const { type, value } of fields.formatToParts(t)) got[type] = value;
    return nameDay(t, +got.year, +got.month, +got.day);
  };
}

function knownReader(zone) {
  try { return makeReader(zone); } catch (e) { return null; } // RangeError: a zone this runtime does not know
}

const ZONES = new Map(); // the zone as asked ('' for none) → the reader of its days

/** The reader of a zone; a missing, empty or unknown zone reads as UTC, as asked. */
function readerFor(timeZone) {
  const key = typeof timeZone === 'string' && timeZone.trim() !== '' ? timeZone : '';
  const cached = ZONES.get(key);
  if (cached) return cached;
  const reader = (key && knownReader(key)) || knownReader('UTC');
  ZONES.set(key, reader);
  return reader;
}

/**
 * The "YYYY-MM-DD" on which the instant falls in that time zone.
 * @param {Date|string} instant a Date, or an ISO string carrying its offset or Z
 * @param {string} [timeZone] an IANA zone; missing or unknown counts as UTC
 * @returns {string|null} null when the instant cannot be read
 */
function dayIn(instant, timeZone) {
  const t = epochMs(instant);
  if (t === null || t < FIRST_MS || t > LAST_MS) return null;
  return readerFor(timeZone)(t);
}

module.exports = { computeStreaks, dayIn };
