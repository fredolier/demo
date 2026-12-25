'use strict';

const DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

// "YYYY-MM-DD" -> integer day number (UTC based, no DST involved), or null.
function dayNumber(s) {
  if (typeof s !== 'string') return null;
  const m = DAY_RE.exec(s);
  if (!m) return null;
  const y = +m[1], mo = +m[2], d = +m[3];
  if (mo < 1 || mo > 12 || d < 1) return null;
  const dt = new Date(0);
  dt.setUTCFullYear(y, mo - 1, d);
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return Math.round(dt.getTime() / 86400000);
}

function computeStreaks(days, today) {
  const t = dayNumber(today);
  if (t === null || !Array.isArray(days)) return { current_streak: 0, longest_streak: 0 };
  const nums = [];
  for (let i = 0; i < days.length; i++) {
    const n = dayNumber(days[i]);
    if (n !== null && n <= t) nums.push(n);
  }
  if (nums.length === 0) return { current_streak: 0, longest_streak: 0 };
  const sorted = Float64Array.from(nums).sort();
  let longest = 0, run = 0, prev = null;
  for (let i = 0; i < sorted.length; i++) {
    const n = sorted[i];
    if (n === prev) continue;
    run = prev !== null && n === prev + 1 ? run + 1 : 1;
    if (run > longest) longest = run;
    prev = n;
  }
  // prev is the latest day (<= today); run is the run ending there.
  const current = prev === t || prev === t - 1 ? run : 0;
  return { current_streak: current, longest_streak: longest };
}

const formatters = new Map();
function getFormatter(tz) {
  if (formatters.has(tz)) return formatters.get(tz);
  let f;
  try {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz, calendar: 'gregory', numberingSystem: 'latn',
      year: 'numeric', month: '2-digit', day: '2-digit',
    });
  } catch (e) {
    f = null;
  }
  if (!f) {
    f = getFormatter('UTC');
  }
  formatters.set(tz, f);
  return f;
}

const ISO_RE = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}(:?\d{2})?)$/i;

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
  let y = '', mo = '', d = '';
  for (const p of parts) {
    if (p.type === 'year') y = p.value;
    else if (p.type === 'month') mo = p.value;
    else if (p.type === 'day') d = p.value;
  }
  return `${y.padStart(4, '0')}-${mo}-${d}`;
}

module.exports = { computeStreaks, dayIn };
