'use strict';

const DAY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const ISO_INSTANT_PATTERN = /^(\d{4})-(\d{2})-(\d{2})[Tt](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?([Zz]|[+-]\d{2}:?\d{2})$/;

// Days since 1970-01-01 in the proleptic Gregorian calendar. Doing the
// calendar arithmetic here keeps streaks independent of the host time zone.
function civilDay(year, month, day) {
  if (month < 1 || month > 12 || day < 1) return null;
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const monthLengths = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (day > monthLengths[month - 1]) return null;

  const adjustedYear = year - (month <= 2 ? 1 : 0);
  const era = Math.floor(adjustedYear / 400);
  const yearOfEra = adjustedYear - era * 400;
  const adjustedMonth = month + (month > 2 ? -3 : 9);
  const dayOfYear = Math.floor((153 * adjustedMonth + 2) / 5) + day - 1;
  const dayOfEra = yearOfEra * 365 + Math.floor(yearOfEra / 4) - Math.floor(yearOfEra / 100) + dayOfYear;
  return era * 146097 + dayOfEra - 719468;
}

function parseDay(value) {
  if (typeof value !== 'string') return null;
  const match = DAY_PATTERN.exec(value);
  if (!match) return null;
  return civilDay(Number(match[1]), Number(match[2]), Number(match[3]));
}

function computeStreaks(days, today) {
  const todayDay = parseDay(today);
  if (todayDay === null) return { current_streak: 0, longest_streak: 0 };

  const uniqueDays = new Set();
  if (Array.isArray(days)) {
    for (const value of days) {
      const day = parseDay(value);
      if (day !== null && day <= todayDay) uniqueDays.add(day);
    }
  }

  if (uniqueDays.size === 0) return { current_streak: 0, longest_streak: 0 };

  const orderedDays = Array.from(uniqueDays).sort((a, b) => a - b);
  let longestStreak = 0;
  let runLength = 0;
  let previousDay = null;

  for (const day of orderedDays) {
    runLength = previousDay !== null && day === previousDay + 1 ? runLength + 1 : 1;
    if (runLength > longestStreak) longestStreak = runLength;
    previousDay = day;
  }

  const lastDay = orderedDays[orderedDays.length - 1];
  const currentStreak = lastDay === todayDay || lastDay === todayDay - 1 ? runLength : 0;
  return { current_streak: currentStreak, longest_streak: longestStreak };
}

const formatters = new Map();

function formatterFor(timeZone) {
  if (typeof timeZone !== 'string' || timeZone.length === 0 || timeZone === 'UTC') return null;
  if (formatters.has(timeZone)) return formatters.get(timeZone);

  let formatter = null;
  try {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      calendar: 'iso8601',
      numberingSystem: 'latn',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    });
  } catch {
    // An absent or unknown zone has UTC semantics.
  }
  formatters.set(timeZone, formatter);
  return formatter;
}

function pad(number) {
  return String(number).padStart(2, '0');
}

function utcDay(date) {
  return `${String(date.getUTCFullYear()).padStart(4, '0')}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

function parseInstant(instant) {
  if (instant instanceof Date) return instant;
  if (typeof instant !== 'string') return null;

  const match = ISO_INSTANT_PATTERN.exec(instant);
  if (!match || civilDay(Number(match[1]), Number(match[2]), Number(match[3])) === null) return null;

  // Date.parse is used only after the syntax and calendar date have been
  // checked, so it cannot silently normalize values such as 2026-02-30.
  let normalized = instant.replace('t', 'T').replace(/z$/i, 'Z');
  normalized = normalized.replace(/([+-]\d{2})(\d{2})$/, '$1:$2');
  const timestamp = Date.parse(normalized);
  return Number.isFinite(timestamp) ? new Date(timestamp) : null;
}

function dayIn(instant, timeZone) {
  const date = parseInstant(instant);
  if (date === null || !Number.isFinite(date.getTime())) return null;

  const formatter = formatterFor(timeZone);
  if (formatter === null) return utcDay(date);

  const parts = formatter.formatToParts(date);
  let year;
  let month;
  let day;
  for (const part of parts) {
    if (part.type === 'year') year = Number(part.value);
    else if (part.type === 'month') month = Number(part.value);
    else if (part.type === 'day') day = Number(part.value);
  }
  if (year === undefined || month === undefined || day === undefined) return null;
  return `${String(year).padStart(4, '0')}-${pad(month)}-${pad(day)}`;
}

module.exports = { computeStreaks, dayIn };
