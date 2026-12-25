'use strict';

const DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

// Days since 1970-01-01 for a proleptic Gregorian date (no Date, so no TZ/DST).
function daysFromCivil(y, m, d) {
  y -= m <= 2 ? 1 : 0;
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;
  const doy = Math.floor((153 * (m + (m > 2 ? -3 : 9)) + 2) / 5) + d - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

function parseDay(s) {
  if (typeof s !== 'string') return null;
  const m = DAY_RE.exec(s);
  if (!m) return null;
  const y = +m[1], mo = +m[2], d = +m[3];
  if (mo < 1 || mo > 12 || d < 1) return null;
  const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  const len = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][mo - 1];
  if (d > len) return null;
  return daysFromCivil(y, mo, d);
}

function computeStreaks(days, today) {
  const t = parseDay(today);
  const set = new Set();
  if (Array.isArray(days)) {
    for (const s of days) {
      const n = parseDay(s);
      if (n !== null && (t === null || n <= t)) set.add(n);
    }
  }
  if (set.size === 0) return { current_streak: 0, longest_streak: 0 };
  const sorted = Array.from(set).sort((a, b) => a - b);
  let longest = 1, run = 1;
  for (let i = 1; i < sorted.length; i++) {
    run = sorted[i] === sorted[i - 1] + 1 ? run + 1 : 1;
    if (run > longest) longest = run;
  }
  let current = 0;
  if (t !== null) {
    let d = set.has(t) ? t : t - 1;
    while (set.has(d)) { current++; d--; }
  }
  return { current_streak: current, longest_streak: longest };
}

const formatters = new Map();
function getFormatter(tz) {
  let f = formatters.get(tz);
  if (f === undefined) {
    try {
      f = new Intl.DateTimeFormat('en-US', {
        timeZone: tz, calendar: 'gregory', numberingSystem: 'latn',
        year: 'numeric', month: '2-digit', day: '2-digit', era: 'short',
      });
    } catch (e) {
      f = null;
    }
    formatters.set(tz, f);
  }
  return f;
}

const ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}(:?\d{2})?)$/i;

function dayIn(instant, timeZone) {
  let date;
  if (instant instanceof Date) date = instant;
  else if (typeof instant === 'string' && ISO_RE.test(instant.trim())) {
    date = new Date(instant.trim());
  } else return null;
  if (Number.isNaN(date.getTime())) return null;
  let f = typeof timeZone === 'string' && timeZone ? getFormatter(timeZone) : null;
  if (!f) f = getFormatter('UTC');
  let parts;
  try { parts = f.formatToParts(date); } catch (e) { return null; }
  let y, m, d, era = 'AD';
  for (const p of parts) {
    if (p.type === 'year') y = p.value;
    else if (p.type === 'month') m = p.value;
    else if (p.type === 'day') d = p.value;
    else if (p.type === 'era') era = p.value;
  }
  if (!y || !m || !d) return null;
  if (/^B/i.test(era)) return null;
  return `${y.padStart(4, '0')}-${m}-${d}`;
}

module.exports = { computeStreaks, dayIn };
