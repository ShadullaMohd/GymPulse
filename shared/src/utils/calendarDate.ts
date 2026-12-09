import { DEFAULT_TIMEZONE, type DurationUnit, type MembershipStatus } from '../constants/domain.js';

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isValidIsoCalendarDate(value: string): boolean {
  const match = ISO_DATE_RE.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

export function parseCalendarDate(isoDate: string): { year: number; month: number; day: number } {
  if (!isValidIsoCalendarDate(isoDate)) {
    throw new Error(`Invalid calendar date: ${isoDate}`);
  }
  const [y, m, d] = isoDate.split('-').map(Number);
  return { year: y!, month: m!, day: d! };
}

export function toUtcMidnightDate(isoDate: string): Date {
  const { year, month, day } = parseCalendarDate(isoDate);
  return new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0));
}

export function dateToIsoCalendar(date: Date | string): string {
  if (typeof date === 'string') {
    if (isValidIsoCalendarDate(date)) return date;
    const parsed = new Date(date);
    if (Number.isNaN(parsed.getTime())) {
      throw new Error(`Invalid date string: ${date}`);
    }
    return parsed.toISOString().slice(0, 10);
  }
  return date.toISOString().slice(0, 10);
}

export function getTodayInTimezone(timeZone: string = DEFAULT_TIMEZONE): string {
  const safeTz = isValidTimezone(timeZone) ? timeZone : DEFAULT_TIMEZONE;
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: safeTz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(new Date());
}

export function getCurrentHourInTimezone(timeZone: string = DEFAULT_TIMEZONE): number {
  const safeTz = isValidTimezone(timeZone) ? timeZone : DEFAULT_TIMEZONE;
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: safeTz,
    hour: '2-digit',
    hour12: false,
  }).formatToParts(new Date());
  const hourStr = parts.find((p) => p.type === 'hour')?.value ?? '0';
  const hour = Number(hourStr);
  return hour === 24 ? 0 : hour;
}

export function isValidTimezone(timeZone: string): boolean {
  try {
    Intl.DateTimeFormat(undefined, { timeZone });
    return true;
  } catch {
    return false;
  }
}

export function addDaysToCalendar(isoDate: string, days: number): string {
  const dt = toUtcMidnightDate(isoDate);
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

function daysInUtcMonth(year: number, monthIndexZero: number): number {
  return new Date(Date.UTC(year, monthIndexZero + 1, 0)).getUTCDate();
}

export function addMonthsToCalendar(isoDate: string, months: number): string {
  const { year, month, day } = parseCalendarDate(isoDate);
  const totalMonths = year * 12 + (month - 1) + months;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonthIndex = ((totalMonths % 12) + 12) % 12;
  const maxDay = daysInUtcMonth(targetYear, targetMonthIndex);
  const clampedDay = Math.min(day, maxDay);
  const dt = new Date(Date.UTC(targetYear, targetMonthIndex, clampedDay));
  return dt.toISOString().slice(0, 10);
}

/**
 * Computes inclusive expiry date for a gym plan.
 * Example: 1 MONTH starting 2026-04-01 -> 2026-04-30 (add 1 month = 2026-05-01, minus 1 day).
 * Example: 30 DAYS starting 2026-04-01 -> 2026-04-30 (add 30 - 1 = 29 days).
 */
export function calculatePlanExpiryDate(
  startDateIso: string,
  durationValue: number,
  durationUnit: DurationUnit,
): string {
  if (durationValue <= 0 || !Number.isInteger(durationValue)) {
    throw new Error('Plan duration value must be a positive integer');
  }
  if (durationUnit === 'DAYS') {
    return addDaysToCalendar(startDateIso, durationValue - 1);
  }
  if (durationUnit === 'MONTHS') {
    const endExclusive = addMonthsToCalendar(startDateIso, durationValue);
    return addDaysToCalendar(endExclusive, -1);
  }
  const endExclusive = addMonthsToCalendar(startDateIso, durationValue * 12);
  return addDaysToCalendar(endExclusive, -1);
}

export function diffCalendarDays(fromIso: string, toIso: string): number {
  const fromMs = toUtcMidnightDate(fromIso).getTime();
  const toMs = toUtcMidnightDate(toIso).getTime();
  return Math.round((toMs - fromMs) / 86_400_000);
}

export function computeMembershipStatus(params: {
  startDate: string | Date;
  expiryDate: string | Date;
  cancelledAt: Date | string | null | undefined;
  todayIso: string;
  expiryThresholdDays: number;
}): MembershipStatus {
  if (params.cancelledAt) {
    return 'CANCELLED';
  }
  const startIso = dateToIsoCalendar(params.startDate);
  const expiryIso = dateToIsoCalendar(params.expiryDate);

  if (params.todayIso < startIso) {
    return 'UPCOMING';
  }
  if (params.todayIso > expiryIso) {
    return 'EXPIRED';
  }
  const daysRemaining = diffCalendarDays(params.todayIso, expiryIso);
  if (daysRemaining <= params.expiryThresholdDays) {
    return 'EXPIRING_SOON';
  }
  return 'ACTIVE';
}

export function formatDateIN(input: string | Date | null | undefined): string {
  if (!input) return '—';
  const iso = dateToIsoCalendar(input);
  const [year, month, day] = iso.split('-');
  return `${day}/${month}/${year}`;
}

export function formatDateTimeIN(
  input: string | Date | null | undefined,
  timeZone: string = DEFAULT_TIMEZONE,
): string {
  if (!input) return '—';
  const dt = typeof input === 'string' ? new Date(input) : input;
  if (Number.isNaN(dt.getTime())) return '—';
  const safeTz = isValidTimezone(timeZone) ? timeZone : DEFAULT_TIMEZONE;
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: safeTz,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(dt);
}

export function formatDurationLabel(value: number, unit: DurationUnit): string {
  const singular = unit.slice(0, -1).toLowerCase();
  const plural = unit.toLowerCase();
  return `${value} ${value === 1 ? singular : plural}`;
}

export function approxDaysFromDuration(value: number, unit: DurationUnit): number {
  if (unit === 'DAYS') return value;
  if (unit === 'MONTHS') return value * 30;
  return value * 365;
}
