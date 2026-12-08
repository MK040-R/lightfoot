/**
 * India-time helpers for leads and follow-ups. Stored in UTC, scheduled and shown in India time
 * (design rule 10). India has no daylight saving, so a fixed +05:30 offset is exact.
 */
const IST_MS = (5 * 60 + 30) * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** The India calendar day of an instant, as YYYY-MM-DD. */
export function indiaDay(at: Date): string {
  return new Date(at.getTime() + IST_MS).toISOString().slice(0, 10);
}

/** YYYY-MM-DD plus n days. */
export function addDays(day: string, n: number): string {
  return new Date(Date.parse(day + "T00:00:00Z") + n * DAY_MS).toISOString().slice(0, 10);
}

/** The UTC instant of hh:mm India time on a day. */
export function atIndiaTime(day: string, hh = 10, mm = 0): Date {
  return new Date(Date.parse(day + "T00:00:00Z") + (hh * 60 + mm) * 60 * 1000 - IST_MS);
}

/** First instant of the next India day: anything due before this is due today or earlier. */
export function endOfIndiaDay(at: Date): Date {
  return atIndiaTime(addDays(indiaDay(at), 1), 0, 0);
}

/** A Postgres DATE column value for a YYYY-MM-DD day. */
export function dateOnly(day: string): Date {
  return new Date(day + "T00:00:00Z");
}

/** YYYY-MM-DD of a DATE column value (stored as UTC midnight). */
export function dayOf(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function isDay(s: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + "T00:00:00Z")) && dayOf(dateOnly(s)) === s;
}

const short = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
const shortUtc = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

/** "8 Dec" for an instant, in India time. */
export function showDay(at: Date): string {
  return short.format(at);
}

/** "8 Dec" for a DATE column value. */
export function showDate(date: Date): string {
  return shortUtc.format(date);
}

/** "today", "yesterday", "3 days ago", "in 2 days", by India calendar days. */
export function relativeDay(at: Date, now: Date): string {
  const diff = Math.round((Date.parse(indiaDay(at)) - Date.parse(indiaDay(now))) / DAY_MS);
  if (diff === 0) return "today";
  if (diff === -1) return "yesterday";
  if (diff === 1) return "tomorrow";
  return diff < 0 ? `${-diff} days ago` : `in ${diff} days`;
}
