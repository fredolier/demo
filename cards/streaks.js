'use strict';

const DAY_PATTERN = /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/;
const ISO_INSTANT_PATTERN = /^([0-9]{4}-[0-9]{2}-[0-9]{2})T([0-9]{2}):([0-9]{2})(?::([0-9]{2})(?:\.([0-9]+))?)?(Z|[+-][0-9]{2}:?[0-9]{2})$/i;
const MONTH_LENGTHS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const formatters = new Map();

// Days are numbered from the Unix epoch, without using the machine's time zone.
function dayNumber(year, month, day) {
  const adjustedYear = year - (month <= 2 ? 1 : 0);
  const era = Math.floor(adjustedYear / 400);
  const yearOfEra = adjustedYear - era * 400;
  const shiftedMonth = month + (month > 2 ? -3 : 9);
  const dayOfYear = Math.floor((153 * shiftedMonth + 2) / 5) + day - 1;
  const dayOfEra = yearOfEra * 365 + Math.floor(yearOfEra / 4) - Math.floor(yearOfEra / 100) + dayOfYear;
  return era * 146097 + dayOfEra - 719468;
}

function parseDay(value) {
  if (typeof value !== 'string') return null;
  const match = DAY_PATTERN.exec(value);
  if (!match) return null;
  const year = Number(match[1]), month = Number(match[2]), day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1) return null;
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const monthLength = month === 2 && leap ? 29 : MONTH_LENGTHS[month - 1];
  if (day > monthLength) return null;
  return dayNumber(year, month, day);
}

function computeStreaks(days, today) {
  const todayNumber = parseDay(today);
  if (todayNumber === null || !Array.isArray(days)) return { current_streak: 0, longest_streak: 0 };

  const reviewed = new Set();
  for (const day of days) {
    const number = parseDay(day);
    if (number !== null && number <= todayNumber) reviewed.add(number);
  }
  if (reviewed.size === 0) return { current_streak: 0, longest_streak: 0 };

  const ordered = Array.from(reviewed).sort((a, b) => a - b);
  let longest = 1, run = 1;
  for (let i = 1; i < ordered.length; i++) {
    run = ordered[i] === ordered[i - 1] + 1 ? run + 1 : 1;
    if (run > longest) longest = run;
  }
  const last = ordered[ordered.length - 1];
  const current = last === todayNumber || last === todayNumber - 1 ? run : 0;
  return { current_streak: current, longest_streak: longest };
}

function parseInstant(instant) {
  if (instant instanceof Date) {
    return Number.isFinite(instant.getTime()) ? instant : null;
  }
  if (typeof instant !== 'string') return null;
  const match = ISO_INSTANT_PATTERN.exec(instant);
  if (!match || parseDay(match[1]) === null) return null;

  const hour = Number(match[2]), minute = Number(match[3]), second = Number(match[4] || 0);
  const fraction = match[5] || '';
  if (minute > 59 || second > 59 || hour > 24) return null;
  if (hour === 24 && (minute !== 0 || second !== 0 || /[1-9]/.test(fraction))) return null;
  if (match[6].toUpperCase() !== 'Z') {
    const offset = match[6].slice(1).replace(':', '');
    if (Number(offset.slice(0, 2)) > 23 || Number(offset.slice(2)) > 59) return null;
  }
  const time = Date.parse(instant);
  return Number.isFinite(time) ? new Date(time) : null;
}

function makeFormatter(timeZone) {
  return new Intl.DateTimeFormat('en-US', {
    timeZone,
    calendar: 'gregory',
    numberingSystem: 'latn',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
}

function formatterFor(timeZone) {
  const requested = typeof timeZone === 'string' && timeZone !== '' ? timeZone : 'UTC';
  if (formatters.has(requested)) return formatters.get(requested);
  let formatter;
  try {
    formatter = makeFormatter(requested);
  } catch {
    // The contract defines an unknown zone as UTC.
    formatter = makeFormatter('UTC');
  }
  formatters.set(requested, formatter);
  return formatter;
}

function dayIn(instant, timeZone) {
  const date = parseInstant(instant);
  if (date === null) return null;
  let year, month, day;
  for (const part of formatterFor(timeZone).formatToParts(date)) {
    if (part.type === 'year') year = part.value;
    else if (part.type === 'month') month = part.value;
    else if (part.type === 'day') day = part.value;
  }
  return `${year.padStart(4, '0')}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
}

module.exports = { computeStreaks, dayIn };
