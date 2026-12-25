/* Streaks of a learner's reviews. CommonJS, no dependency.
 * - computeStreaks(days, today): { current_streak, longest_streak } over "YYYY-MM-DD" strings.
 * - dayIn(instant, timeZone): the "YYYY-MM-DD" an instant (Date, or ISO string with its offset or Z) falls on in an
 *   IANA time zone; an unknown or missing zone counts as UTC, an instant that cannot be read gives null.
 * Days are counted with plain arithmetic on the civil calendar: no Date, no machine time zone, no clock change. An
 * instant is named by an offset of its own, so the machine's zone never decides which day it is. */
'use strict';

const DAY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
// An instant is only read when it says its own offset: a string without one is not a point in time.
const INSTANT_PATTERN = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})$/i;
const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const ZONE_CACHE_LIMIT = 60; // a page asks for a handful of zones; past that, the cache starts again
const UTC = 'UTC';

function isLeapYear(year) { return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0); }

function daysInMonth(year, month) {
  return month === 2 && isLeapYear(year) ? 29 : MONTH_DAYS[month - 1];
}

/** Days since 1970-01-01 of a real "YYYY-MM-DD", or null when the text is not one. */
function dayNumber(text) {
  if (typeof text !== 'string') return null;
  const m = DAY_PATTERN.exec(text);
  if (!m) return null;
  const year = Number(m[1]), month = Number(m[2]), day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) return null;
  // days_from_civil (Howard Hinnant): March opens the arithmetic year, so a leap day is the last one.
  const y = month <= 2 ? year - 1 : year;
  const era = Math.floor(y / 400), yoe = y - era * 400;
  const doy = Math.floor((153 * (month > 2 ? month - 3 : month + 9) + 2) / 5) + day - 1;
  return era * 146097 + yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy - 719468;
}

/** { current_streak, longest_streak }; days may come in any order and repeat, the array is left as it is. */
function computeStreaks(days, today) {
  const end = dayNumber(today);
  const seen = new Set();
  if (Array.isArray(days)) {
    for (const day of days) {
      const n = dayNumber(day);
      if (n !== null && (end === null || n <= end)) seen.add(n);
    }
  }

  let longest = 0, run = 0, previous = null;
  for (const n of [...seen].sort((a, b) => a - b)) {
    run = previous !== null && n === previous + 1 ? run + 1 : 1;
    previous = n;
    if (run > longest) longest = run;
  }

  let current = 0;
  if (end !== null) {
    let last = seen.has(end) ? end : seen.has(end - 1) ? end - 1 : null;
    while (last !== null && seen.has(last)) { current++; last--; }
  }
  return { current_streak: current, longest_streak: longest };
}

const zoneFormats = new Map();

/** The formatter of an IANA zone; a zone that Intl does not know counts as UTC. */
function zoneFormat(timeZone) {
  const name = typeof timeZone === 'string' && timeZone.trim() !== '' ? timeZone.trim() : UTC;
  const known = zoneFormats.get(name);
  if (known) return known;
  let format;
  try {
    format = new Intl.DateTimeFormat('en-US', { timeZone: name, era: 'short', year: 'numeric', month: '2-digit', day: '2-digit' });
  } catch (unknownZone) {
    // an unknown zone is not an error here: it counts as UTC, the caller reads the same in the result
    format = zoneFormats.get(UTC)
      || new Intl.DateTimeFormat('en-US', { timeZone: UTC, era: 'short', year: 'numeric', month: '2-digit', day: '2-digit' });
  }
  if (zoneFormats.size >= ZONE_CACHE_LIMIT) zoneFormats.clear();
  zoneFormats.set(name, format);
  return format;
}

function pad(value, size) { return String(value).padStart(size, '0'); }

function formatDay(year, month, day) {
  const y = year < 0 ? '-' + pad(-year, 4) : pad(year, 4);
  return `${y}-${pad(month, 2)}-${pad(day, 2)}`;
}

/** Epoch milliseconds of a Date or of an ISO string that names its offset, or null. */
function instantMs(instant) {
  if (instant !== null && typeof instant === 'object' && typeof instant.getTime === 'function') {
    const ms = instant.getTime();
    return Number.isFinite(ms) ? ms : null;
  }
  if (typeof instant !== 'string') return null;
  const text = instant.trim();
  const m = INSTANT_PATTERN.exec(text);
  if (!m) return null;
  const year = Number(m[1]), month = Number(m[2]), day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) return null;
  const ms = Date.parse(text); // the string carries its offset, so this is the same instant everywhere
  return Number.isFinite(ms) ? ms : null;
}

/** The "YYYY-MM-DD" an instant falls on in the given IANA time zone, or null when the instant cannot be read. */
function dayIn(instant, timeZone) {
  const ms = instantMs(instant);
  if (ms === null) return null;
  let year = 0, month = 0, day = 0;
  for (const part of zoneFormat(timeZone).formatToParts(ms)) {
    if (part.type === 'year') year = Number(part.value);
    else if (part.type === 'month') month = Number(part.value);
    else if (part.type === 'day') day = Number(part.value);
    else if (part.type === 'era' && /^b/i.test(part.value)) year = 1 - year;
  }
  return formatDay(year, month, day);
}

module.exports = { computeStreaks, dayIn };
