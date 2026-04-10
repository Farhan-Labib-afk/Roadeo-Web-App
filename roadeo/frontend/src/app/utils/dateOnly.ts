const DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 24 * 60 * 60 * 1000;

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

export function isDateOnly(value: string): boolean {
  if (!DATE_ONLY_RE.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day)).toISOString().slice(0, 10) === value;
}

export function dateOnlyFromCalendarDate(value: Date): string {
  return `${value.getFullYear()}-${pad2(value.getMonth() + 1)}-${pad2(value.getDate())}`;
}

export function normalizeDateOnly(value: string): string {
  if (DATE_ONLY_RE.test(value)) {
    if (isDateOnly(value)) return value;
    throw new Error('Invalid date');
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error('Invalid date');
  }

  return parsed.toISOString().slice(0, 10);
}

export function dateOnlyToCalendarDate(value: string): Date | undefined {
  try {
    const normalized = normalizeDateOnly(value);
    const [year, month, day] = normalized.split('-').map(Number);
    return new Date(year, month - 1, day);
  } catch {
    return undefined;
  }
}

export function dateOnlyToUtcMs(value: string): number {
  const normalized = normalizeDateOnly(value);
  const [year, month, day] = normalized.split('-').map(Number);
  return Date.UTC(year, month - 1, day);
}

export function daysBetweenDateOnly(startDate: string, endDate: string): number {
  return Math.ceil((dateOnlyToUtcMs(endDate) - dateOnlyToUtcMs(startDate)) / DAY_MS);
}

export function addDaysToDateOnly(value: string, days: number): string {
  return normalizeDateOnly(new Date(dateOnlyToUtcMs(value) + days * DAY_MS).toISOString());
}

export function compareDateOnly(a: string, b: string): number {
  return normalizeDateOnly(a).localeCompare(normalizeDateOnly(b));
}

export function todayDateOnly(now = new Date()): string {
  return dateOnlyFromCalendarDate(now);
}

export function formatDateOnly(
  value: string,
  options: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' },
): string {
  const date = dateOnlyToCalendarDate(value);
  if (!date) return 'Date unavailable';
  return new Intl.DateTimeFormat('en-US', options).format(date);
}

export function formatDateOnlyRange(
  startDate: string,
  endDate: string,
  options: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' },
): string {
  return `${formatDateOnly(startDate, options)} - ${formatDateOnly(endDate, options)}`;
}
