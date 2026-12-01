/**
 * All school dates and wall-clock times are evaluated in Oman, never in the
 * device's time zone. Oman is UTC+4 year-round (no daylight saving).
 */
export const SCHOOL_TIME_ZONE = "Asia/Muscat";
const SCHOOL_UTC_OFFSET = "+04:00";

const WEEKDAY_KEYS = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
] as const;

export const ARABIC_DAYS: Record<string, string> = {
  sunday: "الأحد",
  monday: "الاثنين",
  tuesday: "الثلاثاء",
  wednesday: "الأربعاء",
  thursday: "الخميس",
  friday: "الجمعة",
  saturday: "السبت",
};

export const ARABIC_WEEKDAYS = [
  "الأحد",
  "الاثنين",
  "الثلاثاء",
  "الأربعاء",
  "الخميس",
  "الجمعة",
  "السبت",
];

const zonedFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: SCHOOL_TIME_ZONE,
  calendar: "gregory",
  numberingSystem: "latn",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

interface ZonedParts {
  year: string;
  month: string;
  day: string;
  hour: string;
  minute: string;
}

function zonedParts(date: Date): ZonedParts {
  const parts = zonedFormatter.formatToParts(date);
  const read = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  return {
    year: read("year"),
    month: read("month"),
    day: read("day"),
    hour: read("hour"),
    minute: read("minute"),
  };
}

/** Gregorian "YYYY-MM-DD" in the school's time zone. */
export function todayISO(date: Date = new Date()): string {
  const { year, month, day } = zonedParts(date);
  return `${year}-${month}-${day}`;
}

/** Weekday key ("sunday" … "saturday") in the school's time zone. */
export function weekdayKey(date: Date = new Date()): string {
  const dayOfWeek = new Date(`${todayISO(date)}T00:00:00Z`).getUTCDay();
  return WEEKDAY_KEYS[dayOfWeek];
}

/** Friday and Saturday are the weekend; no attendance is expected. */
export function isWeekend(date: Date = new Date()): boolean {
  const day = new Date(`${todayISO(date)}T00:00:00Z`).getUTCDay();
  return day === 5 || day === 6;
}

/** Parses "YYYY-MM-DD" as a school-zone day, so it never shifts a day. */
function parseDate(value: string | Date): Date {
  if (value instanceof Date) return value;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return new Date(`${value}T00:00:00${SCHOOL_UTC_OFFSET}`);
  }
  return new Date(value);
}

export function formatArabicDate(
  value: string | Date,
  options: Intl.DateTimeFormatOptions = { day: "numeric", month: "long" }
): string {
  const date = parseDate(value);
  if (Number.isNaN(date.getTime())) return "--";
  return new Intl.DateTimeFormat("ar-OM", {
    ...options,
    timeZone: SCHOOL_TIME_ZONE,
    calendar: "gregory",
  }).format(date);
}

export function formatTime(value: string | null | undefined): string {
  if (!value) return "--";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("ar-OM", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: SCHOOL_TIME_ZONE,
    calendar: "gregory",
  }).format(date);
}

/** Current school wall-clock time as "HH:mm". */
export function currentTimeLabel(date: Date = new Date()): string {
  const { hour, minute } = zonedParts(date);
  return `${hour}:${minute}`;
}

/** Minutes since midnight for an "HH:mm" string. */
export function minutesFromTime(time: string): number {
  const [hours, minutes] = time.split(":").map(Number);
  return (hours || 0) * 60 + (minutes || 0);
}

export function isAfterTime(reference: string, now: Date = new Date()): boolean {
  return minutesFromTime(currentTimeLabel(now)) > minutesFromTime(reference);
}

/** Start of the current week (Sunday) and of the current month, school-zone. */
export function periodStart(
  period: "day" | "week" | "month",
  now: Date = new Date()
): string {
  const today = todayISO(now);
  if (period === "month") return `${today.slice(0, 7)}-01`;
  if (period === "week") {
    const start = new Date(`${today}T00:00:00Z`);
    start.setUTCDate(start.getUTCDate() - start.getUTCDay());
    return start.toISOString().slice(0, 10);
  }
  return today;
}
