'use strict';

const DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function daysFromCivil(y, m, d) {
  y -= m <= 2 ? 1 : 0;
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;
  const doy = Math.floor((153 * (m + (m > 2 ? -3 : 9)) + 2) / 5) + d - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

function dim(y, m) {
  if (m === 2) return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0 ? 29 : 28;
  return [4, 6, 9, 11].includes(m) ? 30 : 31;
}

// Day number (pure calendar arithmetic, no time zone) or null.
function parseDay(s) {
  if (typeof s !== 'string') return null;
  const m = DAY_RE.exec(s);
  if (!m) return null;
  const y = +m[1], mo = +m[2], d = +m[3];
  if (mo < 1 || mo > 12 || d < 1 || d > dim(y, mo)) return null;
  return daysFromCivil(y, mo, d);
}

function computeStreaks(days, today) {
  const t = parseDay(today);
  if (t === null || !Array.isArray(days)) return { current_streak: 0, longest_streak: 0 };
  const nums = [];
  for (let i = 0; i < days.length; i++) {
    const n = parseDay(days[i]);
    if (n !== null && n <= t) nums.push(n);
  }
  if (nums.length === 0) return { current_streak: 0, longest_streak: 0 };
  nums.sort((a, b) => a - b);
  let longest = 0, run = 0, prev = null;
  for (const n of nums) {
    if (n === prev) continue;
    run = prev !== null && n === prev + 1 ? run + 1 : 1;
    if (run > longest) longest = run;
    prev = n;
  }
  // prev is the latest day (<= today); run is the streak ending there.
  const current = prev === t || prev === t - 1 ? run : 0;
  return { current_streak: current, longest_streak: longest };
}

const formatters = new Map();
function getFormatter(tz) {
  let f = formatters.get(tz);
  if (f === undefined) {
    try {
      f = new Intl.DateTimeFormat('en-US', {
        timeZone: tz, calendar: 'gregory', numberingSystem: 'latn',
        year: 'numeric', month: '2-digit', day: '2-digit',
      });
    } catch (e) {
      f = getFormatter('UTC');
    }
    formatters.set(tz, f);
  }
  return f;
}

const ISO_RE = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|z|[+-]\d{2}(:?\d{2})?)$/;

function dayIn(instant, timeZone) {
  let date;
  if (instant instanceof Date) date = instant;
  else if (typeof instant === 'string' && ISO_RE.test(instant.trim())) {
    date = new Date(instant.trim().replace(' ', 'T'));
  } else return null;
  if (Number.isNaN(date.getTime())) return null;
  const tz = typeof timeZone === 'string' && timeZone ? timeZone : 'UTC';
  let parts;
  try {
    parts = getFormatter(tz).formatToParts(date);
  } catch (e) {
    return null;
  }
  const o = {};
  for (const p of parts) o[p.type] = p.value;
  let y = o.year;
  if (o.era === 'BC') return null;
  y = y.padStart(4, '0');
  return `${y}-${o.month}-${o.day}`;
}

module.exports = { computeStreaks, dayIn };
