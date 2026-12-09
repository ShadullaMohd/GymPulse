import {
  addDaysToCalendar,
  addMonthsToCalendar,
  DEFAULT_TIMEZONE,
  getTodayInTimezone,
  isValidTimezone,
  parseCalendarDate,
  type DateFilterPreset,
} from '@fitledger/shared';

function getTimezoneOffsetMs(utcRef: Date, timeZone: string): number {
  const safeTz = isValidTimezone(timeZone) ? timeZone : DEFAULT_TIMEZONE;
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: safeTz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(utcRef);

  const map: Record<string, number> = {};
  for (const part of parts) {
    if (part.type !== 'literal') {
      map[part.type] = Number(part.value);
    }
  }
  const hr = map.hour === 24 ? 0 : (map.hour ?? 0);
  const asUtc = Date.UTC(
    map.year ?? 1970,
    (map.month ?? 1) - 1,
    map.day ?? 1,
    hr,
    map.minute ?? 0,
    map.second ?? 0,
  );
  return asUtc - utcRef.getTime();
}

export function zonedStartOfDayUtc(isoDate: string, timeZone: string): Date {
  const { year, month, day } = parseCalendarDate(isoDate);
  const guessUtc = new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0));
  const offset1 = getTimezoneOffsetMs(guessUtc, timeZone);
  const candidate = new Date(guessUtc.getTime() - offset1);
  const offset2 = getTimezoneOffsetMs(candidate, timeZone);
  return new Date(guessUtc.getTime() - offset2);
}

export function zonedRangeToUtc(fromIso: string, toIso: string, timeZone: string): {
  startUtc: Date;
  endExclusiveUtc: Date;
} {
  const nextDay = addDaysToCalendar(toIso, 1);
  return {
    startUtc: zonedStartOfDayUtc(fromIso, timeZone),
    endExclusiveUtc: zonedStartOfDayUtc(nextDay, timeZone),
  };
}

export function utcToZonedCalendarDate(dt: Date, timeZone: string): string {
  const safeTz = isValidTimezone(timeZone) ? timeZone : DEFAULT_TIMEZONE;
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: safeTz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(dt);
}

export function resolveDatePresetRange(
  preset: DateFilterPreset,
  timeZone: string,
  customFrom?: string,
  customTo?: string,
): { fromIso: string; toIso: string } {
  const todayIso = getTodayInTimezone(timeZone);

  if (preset === 'today') {
    return { fromIso: todayIso, toIso: todayIso };
  }
  if (preset === 'last_7_days') {
    return { fromIso: addDaysToCalendar(todayIso, -6), toIso: todayIso };
  }
  if (preset === 'last_month') {
    const firstOfThisMonth = `${todayIso.slice(0, 7)}-01`;
    const lastOfPrevMonth = addDaysToCalendar(firstOfThisMonth, -1);
    const firstOfPrevMonth = `${lastOfPrevMonth.slice(0, 7)}-01`;
    return { fromIso: firstOfPrevMonth, toIso: lastOfPrevMonth };
  }
  if (preset === 'custom' && customFrom && customTo) {
    return customFrom <= customTo
      ? { fromIso: customFrom, toIso: customTo }
      : { fromIso: customTo, toIso: customFrom };
  }
  // this_month default
  const firstOfThisMonth = `${todayIso.slice(0, 7)}-01`;
  return { fromIso: firstOfThisMonth, toIso: todayIso };
}

export function resolveReportWindow(
  period: 'daily' | 'weekly' | 'monthly',
  timeZone: string,
  anchorDateIso?: string,
  customFrom?: string,
  customTo?: string,
): { fromIso: string; toIso: string; label: string } {
  const todayIso = getTodayInTimezone(timeZone);
  const anchor = anchorDateIso || todayIso;

  if (customFrom && customTo) {
    const fromIso = customFrom <= customTo ? customFrom : customTo;
    const toIso = customFrom <= customTo ? customTo : customFrom;
    return { fromIso, toIso, label: `${fromIso} to ${toIso}` };
  }

  if (period === 'daily') {
    return { fromIso: anchor, toIso: anchor, label: `Daily Report (${anchor})` };
  }

  if (period === 'weekly') {
    return {
      fromIso: addDaysToCalendar(anchor, -6),
      toIso: anchor,
      label: `Weekly Report (${addDaysToCalendar(anchor, -6)} to ${anchor})`,
    };
  }

  const firstOfMonth = `${anchor.slice(0, 7)}-01`;
  const nextMonthFirst = addMonthsToCalendar(firstOfMonth, 1);
  const lastOfMonth = addDaysToCalendar(nextMonthFirst, -1);
  return {
    fromIso: firstOfMonth,
    toIso: lastOfMonth,
    label: `Monthly Report (${anchor.slice(0, 7)})`,
  };
}
