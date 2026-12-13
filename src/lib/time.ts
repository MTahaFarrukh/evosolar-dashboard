export type LocalDateParts = {
  year: number;
  month: number;
  day: number;
};

export type ZonedDateTimeParts = LocalDateParts & {
  hour: number;
  minute: number;
  second: number;
};

const formatterCache = new Map<string, Intl.DateTimeFormat>();

function getFormatter(timeZone: string): Intl.DateTimeFormat {
  const cached = formatterCache.get(timeZone);
  if (cached) return cached;

  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  formatterCache.set(timeZone, formatter);
  return formatter;
}

function getZonedParts(date: Date, timeZone: string): ZonedDateTimeParts {
  const parts = getFormatter(timeZone).formatToParts(date);
  const values: Record<string, number> = {};

  for (const part of parts) {
    if (part.type !== "literal") {
      values[part.type] = Number(part.value);
    }
  }

  return {
    year: values.year ?? 1970,
    month: values.month ?? 1,
    day: values.day ?? 1,
    hour: values.hour ?? 0,
    minute: values.minute ?? 0,
    second: values.second ?? 0,
  };
}

function getTimeZoneOffsetMs(date: Date, timeZone: string): number {
  const parts = getZonedParts(date, timeZone);
  const asUtc = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  );
  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
}

function zonedPartsToUtc(
  parts: ZonedDateTimeParts,
  timeZone: string,
): Date {
  const guess = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  );
  let offset = getTimeZoneOffsetMs(new Date(guess), timeZone);
  let utc = guess - offset;
  offset = getTimeZoneOffsetMs(new Date(utc), timeZone);
  utc = guess - offset;
  return new Date(utc);
}

export function getLocalDateParts(
  date: Date,
  timeZone: string,
): LocalDateParts {
  const parts = getZonedParts(date, timeZone);
  return { year: parts.year, month: parts.month, day: parts.day };
}

export function getLocalDateKey(parts: LocalDateParts): string {
  return `${parts.year}-${String(parts.month).padStart(2, "0")}-${String(
    parts.day,
  ).padStart(2, "0")}`;
}

export function addDaysToLocalDate(
  parts: LocalDateParts,
  days: number,
): LocalDateParts {
  const date = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + days));
  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
  };
}

export function dateOnlyToUtc(parts: LocalDateParts): Date {
  return new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
}

export function dateKeyFromDbDate(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(
    2,
    "0",
  )}-${String(date.getUTCDate()).padStart(2, "0")}`;
}

export function getPreviousLocalDate(
  date: Date,
  timeZone: string,
): LocalDateParts {
  return addDaysToLocalDate(getLocalDateParts(date, timeZone), -1);
}

export function getPreviousLocalDateKey(
  date: Date,
  timeZone: string,
): string {
  return getLocalDateKey(getPreviousLocalDate(date, timeZone));
}

export function getUtcRangeForLocalDate(
  parts: LocalDateParts,
  timeZone: string,
): { start: Date; end: Date } {
  const start = zonedPartsToUtc(
    { ...parts, hour: 0, minute: 0, second: 0 },
    timeZone,
  );
  const next = addDaysToLocalDate(parts, 1);
  const end = zonedPartsToUtc(
    { ...next, hour: 0, minute: 0, second: 0 },
    timeZone,
  );
  return { start, end };
}

export function getLastNCompletedDateKeys(
  now: Date,
  timeZone: string,
  days: number,
): string[] {
  const keys: string[] = [];
  let cursor = getPreviousLocalDate(now, timeZone);

  for (let i = 0; i < days; i += 1) {
    keys.push(getLocalDateKey(cursor));
    cursor = addDaysToLocalDate(cursor, -1);
  }

  return keys.reverse();
}

export function getMonthToDateKeys(now: Date, timeZone: string): string[] {
  const yesterday = getPreviousLocalDate(now, timeZone);
  const keys: string[] = [];
  let cursor: LocalDateParts = {
    year: yesterday.year,
    month: yesterday.month,
    day: 1,
  };

  while (
    cursor.year < yesterday.year ||
    (cursor.year === yesterday.year && cursor.month < yesterday.month) ||
    (cursor.year === yesterday.year &&
      cursor.month === yesterday.month &&
      cursor.day <= yesterday.day)
  ) {
    keys.push(getLocalDateKey(cursor));
    cursor = addDaysToLocalDate(cursor, 1);
  }

  return keys;
}
