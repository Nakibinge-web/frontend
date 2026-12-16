/**
 * Centralized application date formatting utilities.
 * Standardizes all displayed dates across the application to DD/MM/YY
 * (day first, then month, then 2-digit year).
 */

const ISO_DATE_ONLY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const ALREADY_DMY_RE = /^(\d{2})\/(\d{2})\/(\d{2})$/;

function pad2(n) {
  return String(n).padStart(2, '0');
}

export function parseAppDate(value) {
  if (value === null || value === undefined || value === '') return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }

  const str = String(value).trim();
  if (!str) return null;

  // Date-only strings (YYYY-MM-DD) should stay in local calendar date without UTC shift
  const dateOnly = ISO_DATE_ONLY_RE.exec(str);
  if (dateOnly) {
    const year = Number(dateOnly[1]);
    const month = Number(dateOnly[2]);
    const day = Number(dateOnly[3]);
    const localDate = new Date(year, month - 1, day);
    return Number.isNaN(localDate.getTime()) ? null : localDate;
  }

  const dmy = ALREADY_DMY_RE.exec(str);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]);
    const year = 2000 + Number(dmy[3]);
    const localDate = new Date(year, month - 1, day);
    return Number.isNaN(localDate.getTime()) ? null : localDate;
  }

  const parsed = new Date(str);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * Formats a date value as DD/MM/YY (e.g., 04/12/26).
 */
export function formatDate(value, fallback = '—') {
  if (value === null || value === undefined || value === '') return fallback;

  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return fallback;
    if (ALREADY_DMY_RE.test(trimmed)) return trimmed;

    const dateOnly = ISO_DATE_ONLY_RE.exec(trimmed);
    if (dateOnly) {
      return `${dateOnly[3]}/${dateOnly[2]}/${dateOnly[1].slice(-2)}`;
    }
  }

  const d = parseAppDate(value);
  if (!d) return fallback;

  const dd = pad2(d.getDate());
  const mm = pad2(d.getMonth() + 1);
  const yy = String(d.getFullYear()).slice(-2);
  return `${dd}/${mm}/${yy}`;
}

/**
 * Formats time as HH:MM (or HH:MM:SS when seconds: true).
 */
export function formatTime(value, { seconds = false, fallback = '' } = {}) {
  const d = parseAppDate(value);
  if (!d) return fallback;

  const hh = pad2(d.getHours());
  const min = pad2(d.getMinutes());
  if (seconds) {
    return `${hh}:${min}:${pad2(d.getSeconds())}`;
  }
  return `${hh}:${min}`;
}

/**
 * Formats a date + time value as "DD/MM/YY HH:MM" (e.g., 04/12/26 14:30).
 */
export function formatDateTime(value, fallback = '—', { seconds = false } = {}) {
  const d = parseAppDate(value);
  if (!d) return fallback;
  const datePart = formatDate(d, fallback);
  const timePart = formatTime(d, { seconds });
  return timePart ? `${datePart} ${timePart}` : datePart;
}

/**
 * Formats a start/end date range as "DD/MM/YY - DD/MM/YY" (or single "DD/MM/YY").
 */
export function formatDateRange(start, end, fallback = '—') {
  const s = formatDate(start, '');
  const e = formatDate(end, '');
  if (!s && !e) return fallback;
  if (!e || s === e) return s || e;
  return `${s} - ${e}`;
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function getOrdinalSuffix(day) {
  const mod100 = day % 100;
  if (mod100 >= 11 && mod100 <= 13) return 'th';
  switch (day % 10) {
    case 1:
      return 'st';
    case 2:
      return 'nd';
    case 3:
      return 'rd';
    default:
      return 'th';
  }
}

/**
 * Formats a date value as "14th December 2026" (ordinal day, full month name, 4-digit year).
 */
export function formatLongOrdinalDate(value, fallback = '—') {
  const d = parseAppDate(value);
  if (!d) return fallback;

  const day = d.getDate();
  const suffix = getOrdinalSuffix(day);
  const monthName = MONTH_NAMES[d.getMonth()];
  const year = d.getFullYear();
  return `${day}${suffix} ${monthName} ${year}`;
}
