/* Review streaks: the run of days a learner reviewed, and the day an instant falls on somewhere.
 * No dependency. CommonJS.
 * - computeStreaks(days, today): { current_streak, longest_streak }. days are "YYYY-MM-DD" strings, in any order,
 *   with repeats; what is not a real day and what is after today is ignored. The current streak ends today, or
 *   yesterday when today has no review yet. The input array is left as it was.
 * - dayIn(instant, timeZone): the "YYYY-MM-DD" of instant (a Date, or an ISO string with its offset or Z) in that
 *   IANA time zone, UTC when the zone is missing or unknown, null when the instant cannot be read.
 * Pure arithmetic for the days and Intl for the zones: neither the machine's time zone nor a clock change has a say. */
'use strict';

const DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const INSTANT_RE = /^(\d{4})-(\d{2})-(\d{2})(?:[Tt ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?(Z|z|[+-]\d{2}:?\d{2})?)?$/;

function isLeapYear(y) {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

function daysInMonth(y, m) {
  if (m === 2) return isLeapYear(y) ? 29 : 28;
  return m === 4 || m === 6 || m === 9 || m === 11 ? 30 : 31;
}

/* Days since 1970-01-01 of a civil day (Howard Hinnant's algorithm), valid for every year. */
function daysFromCivil(y, m, d) {
  const yy = y - (m <= 2 ? 1 : 0);
  const era = Math.floor(yy / 400);
  const yoe = yy - era * 400;
  const doy = Math.floor((153 * (m + (m > 2 ? -3 : 9)) + 2) / 5) + d - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

/* The day number of a strict "YYYY-MM-DD" real day, or null. */
function dayNumber(value) {
  if (typeof value !== 'string') return null;
  const m = DAY_RE.exec(value);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > daysInMonth(y, mo)) return null;
  return daysFromCivil(y, mo, d);
}

/* Epoch milliseconds of an instant given as a Date or an ISO string, or null when it cannot be read. */
function instantMs(instant) {
  if (Object.prototype.toString.call(instant) === '[object Date]') {
    const t = instant.getTime();
    return Number.isFinite(t) ? t : null;
  }
  if (typeof instant !== 'string') return null;
  const m = INSTANT_RE.exec(instant.trim());
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > daysInMonth(y, mo)) return null;
  const hh = m[4] === undefined ? 0 : Number(m[4]);
  const mi = m[5] === undefined ? 0 : Number(m[5]);
  const ss = m[6] === undefined ? 0 : Number(m[6]);
  if (hh > 23 || mi > 59 || ss > 59) return null;
  const frac = m[7] === undefined ? 0 : Number((m[7] + '000').slice(0, 3));
  let offset = 0; // minutes east of UTC
  const tz = m[8];
  if (tz && tz !== 'Z' && tz !== 'z') {
    const sign = tz[0] === '-' ? -1 : 1;
    const digits = tz.slice(1).replace(':', '');
    const oh = Number(digits.slice(0, 2));
    const om = Number(digits.slice(2, 4));
    if (oh > 23 || om > 59) return null;
    offset = sign * (oh * 60 + om);
  }
  const t = daysFromCivil(y, mo, d) * 86400000 + (hh * 60 + mi) * 60000 + ss * 1000 + frac - offset * 60000;
  return Number.isFinite(t) ? t : null;
}

const formatters = new Map();

/* A fast formatter ("YYYY-MM-DD" through en-CA) and a parts one for the zones where that text is not that shape.
 * An unknown or missing zone is UTC. */
function formattersFor(timeZone) {
  const name = typeof timeZone === 'string' && timeZone.trim() !== '' ? timeZone.trim() : 'UTC';
  let pair = formatters.get(name);
  if (pair) return pair;
  const build = zone => [
    new Intl.DateTimeFormat('en-CA', {
      timeZone: zone, calendar: 'gregory', numberingSystem: 'latn',
      year: 'numeric', month: '2-digit', day: '2-digit',
    }),
    new Intl.DateTimeFormat('en-US', {
      timeZone: zone, calendar: 'gregory', numberingSystem: 'latn',
      year: 'numeric', month: '2-digit', day: '2-digit',
    }),
  ];
  try {
    pair = build(name);
  } catch (e) {
    // Intl refuses an unknown zone name (RangeError): UTC is what the contract asks for then.
    pair = build('UTC');
  }
  formatters.set(name, pair);
  return pair;
}

function pad(n, width) {
  return String(n).padStart(width, '0');
}

function dayIn(instant, timeZone) {
  const t = instantMs(instant);
  if (t === null) return null;
  const zone = typeof timeZone === 'string' && timeZone.trim() !== '' ? timeZone.trim() : 'UTC';
  const date = new Date(t);
  if (/^(utc|etc\/utc|gmt|etc\/gmt)$/i.test(zone)) {
    const iso = date.toISOString();
    if (/^\d{4}-\d{2}-\d{2}/.test(iso)) return iso.slice(0, 10);
  }
  const [fast, parts] = formattersFor(zone);
  const text = fast.format(date);
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
  let y = 0;
  let mo = 0;
  let d = 0;
  for (const p of parts.formatToParts(date)) {
    if (p.type === 'year') y = Number(p.value);
    else if (p.type === 'month') mo = Number(p.value);
    else if (p.type === 'day') d = Number(p.value);
  }
  if (!y && !mo && !d) return null;
  return pad(y, 4) + '-' + pad(mo, 2) + '-' + pad(d, 2);
}

function computeStreaks(days, today) {
  const todayNum = dayNumber(today);
  if (todayNum === null || !Array.isArray(days)) return { current_streak: 0, longest_streak: 0 };
  const seen = new Set();
  for (let i = 0; i < days.length; i++) {
    const n = dayNumber(days[i]);
    if (n !== null && n <= todayNum) seen.add(n);
  }
  if (seen.size === 0) return { current_streak: 0, longest_streak: 0 };
  const sorted = Array.from(seen).sort((a, b) => a - b);
  let longest = 1;
  let run = 1;
  let current = 0;
  for (let i = 0; i < sorted.length; i++) {
    const n = sorted[i];
    if (i > 0 && n === sorted[i - 1] + 1) run++;
    else run = 1;
    if (run > longest) longest = run;
    if (n === todayNum || n === todayNum - 1) current = run;
  }
  return { current_streak: current, longest_streak: longest };
}

module.exports = { computeStreaks, dayIn };
