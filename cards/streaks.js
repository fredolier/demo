'use strict';

const DAY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const ISO_INSTANT_PATTERN = /^(\d{4}-\d{2}-\d{2})T.+(?:Z|[+-]\d{2}:?\d{2})$/i;
const MONTH_LENGTHS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const formatters = new Map();

function isLeapYear(year) {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

// Integer calendar arithmetic keeps streaks independent of local time and DST.
function civilDayNumber(year, month, day) {
  const adjustedYear = year - (month <= 2 ? 1 : 0);
  const era = Math.floor(adjustedYear / 400);
  const yearOfEra = adjustedYear - era * 400;
  const shiftedMonth = month + (month > 2 ? -3 : 9);
  const dayOfYear = Math.floor((153 * shiftedMonth + 2) / 5) + day - 1;
  const dayOfEra = yearOfEra * 365 + Math.floor(yearOfEra / 4) - Math.floor(yearOfEra / 100) + dayOfYear;
  return era * 146097 + dayOfEra - 719468;
}

function parseDayNumber(value) {
  if (typeof value !== 'string') return null;
  const match = DAY_PATTERN.exec(value);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12) return null;

  const monthLength = month === 2 && isLeapYear(year) ? 29 : MONTH_LENGTHS[month - 1];
  if (day < 1 || day > monthLength) return null;
  return civilDayNumber(year, month, day);
}

function computeStreaks(days, today) {
  const todayNumber = parseDayNumber(today);
  if (todayNumber === null || !Array.isArray(days)) {
    return { current_streak: 0, longest_streak: 0 };
  }

  const uniqueDays = new Set();
  for (const value of days) {
    const dayNumber = parseDayNumber(value);
    if (dayNumber !== null && dayNumber <= todayNumber) uniqueDays.add(dayNumber);
  }

  const orderedDays = Array.from(uniqueDays).sort((a, b) => a - b);
  let longestStreak = 0;
  let runLength = 0;
  let previousDay = null;
  for (const dayNumber of orderedDays) {
    runLength = previousDay !== null && dayNumber === previousDay + 1 ? runLength + 1 : 1;
    longestStreak = Math.max(longestStreak, runLength);
    previousDay = dayNumber;
  }

  const currentEnd = uniqueDays.has(todayNumber) ? todayNumber : todayNumber - 1;
  let currentStreak = 0;
  if (uniqueDays.has(currentEnd)) {
    currentStreak = 1;
    while (uniqueDays.has(currentEnd - currentStreak)) currentStreak += 1;
  }

  return { current_streak: currentStreak, longest_streak: longestStreak };
}

function readInstant(instant) {
  if (instant instanceof Date) {
    return Number.isFinite(instant.getTime()) ? instant : null;
  }
  if (typeof instant !== 'string') return null;

  // An explicit offset prevents Date.parse from consulting the machine's zone.
  const match = ISO_INSTANT_PATTERN.exec(instant);
  if (!match || parseDayNumber(match[1]) === null) return null;
  const timestamp = Date.parse(instant);
  return Number.isFinite(timestamp) ? new Date(timestamp) : null;
}

function createFormatter(timeZone) {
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
  const zone = typeof timeZone === 'string' && timeZone.length > 0 ? timeZone : 'UTC';
  if (formatters.has(zone)) return formatters.get(zone);

  let formatter;
  try {
    formatter = createFormatter(zone);
  } catch {
    formatter = createFormatter('UTC');
  }
  formatters.set(zone, formatter);
  return formatter;
}

function dayIn(instant, timeZone) {
  const date = readInstant(instant);
  if (date === null) return null;

  const parts = {};
  for (const part of formatterFor(timeZone).formatToParts(date)) {
    if (part.type === 'year' || part.type === 'month' || part.type === 'day') {
      parts[part.type] = part.value;
    }
  }
  return `${parts.year.padStart(4, '0')}-${parts.month.padStart(2, '0')}-${parts.day.padStart(2, '0')}`;
}

module.exports = { computeStreaks, dayIn };
