import { DAYS, readHours, type Day, type Hours } from "@/lib/gym-setup/hours";
import { addDays, atIndiaTime, indiaDay } from "@/lib/members/dates";

/**
 * PT time maths. Pure functions, no database: easy to test.
 * Times are India time ("HH:MM"), instants are UTC Dates (design rule 10).
 */

export type Span = { start: Date; end: Date };

/** A trainer's PT hours: their own if set, else the gym's opening hours, else nothing. */
export function trainerHours(own: unknown, gym: unknown): Hours | null {
  const mine = readHours(own);
  if (mine && DAYS.some((d) => mine[d].length)) return mine;
  return readHours(gym);
}

/** mon..sun for a YYYY-MM-DD day. */
export function weekdayOf(day: string): Day {
  const js = new Date(day + "T00:00:00Z").getUTCDay(); // 0 = Sunday
  return DAYS[(js + 6) % 7]!;
}

/** Monday of the India week containing a day. */
export function weekStart(day: string): string {
  return addDays(day, -DAYS.indexOf(weekdayOf(day)));
}

const toMin = (t: string) => {
  const [h, m] = t.split(":").map(Number) as [number, number];
  return h * 60 + m;
};

export function overlaps(a: Span, b: Span): boolean {
  return a.start < b.end && b.start < a.end;
}

/** Parse "HH:MM" on a day into a UTC instant, or null if malformed. */
export function at(day: string, hhmm: string): Date | null {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(hhmm)) return null;
  const [h, m] = hhmm.split(":").map(Number) as [number, number];
  return atIndiaTime(day, h, m);
}

/** "HH:MM" India time of an instant. */
export function hhmm(d: Date): string {
  const ist = new Date(d.getTime() + (5 * 60 + 30) * 60 * 1000);
  return ist.toISOString().slice(11, 16);
}

/** "7 am", "6:30 pm". */
export function showTime(d: Date): string {
  const [h, m] = hhmm(d).split(":").map(Number) as [number, number];
  const h12 = h % 12 === 0 ? 12 : h % 12;
  const ampm = h < 12 ? "am" : "pm";
  return m === 0 ? `${h12} ${ampm}` : `${h12}:${String(m).padStart(2, "0")} ${ampm}`;
}

/**
 * Start times a member can book on a day: inside the trainer's hours, a whole session long,
 * not touching anything busy, and not before `notBefore`. Starts step every `step` minutes
 * (30 by default, or the session length if shorter), so a 60-minute session can start on the half hour.
 */
export function freeStarts(day: string, hours: Hours | null, sessionMins: number, busy: Span[], notBefore: Date, step = Math.min(30, sessionMins)): Date[] {
  if (!hours) return [];
  const out: Date[] = [];
  for (const [from, to] of hours[weekdayOf(day)]) {
    for (let t = toMin(from); t + sessionMins <= toMin(to); t += step) {
      const start = atIndiaTime(day, Math.floor(t / 60), t % 60);
      const span = { start, end: new Date(start.getTime() + sessionMins * 60_000) };
      if (start < notBefore) continue;
      if (busy.some((b) => overlaps(span, b))) continue;
      out.push(start);
    }
  }
  return out;
}

/** True if a session starting at `start` fits inside the trainer's hours on its day. */
export function withinHours(start: Date, sessionMins: number, hours: Hours | null): boolean {
  if (!hours) return false;
  const day = indiaDay(start);
  const s = toMin(hhmm(start));
  return hours[weekdayOf(day)].some(([a, b]) => s >= toMin(a) && s + sessionMins <= toMin(b));
}

/**
 * Days for "repeat weekly": from `first` (inclusive), every listed weekday, for `weeks` weeks
 * counted from first's week. `first` itself is always included. Sorted, no duplicates.
 */
export function repeatDays(first: string, weekdays: Day[], weeks: number): string[] {
  const days = new Set<string>([first]);
  const monday = weekStart(first);
  for (let w = 0; w < weeks; w++) {
    for (const wd of weekdays) {
      const d = addDays(monday, w * 7 + DAYS.indexOf(wd));
      if (d > first) days.add(d);
    }
  }
  return [...days].sort();
}

/** The seven days of the week starting `monday`. */
export function weekDays(monday: string): string[] {
  return DAYS.map((_, i) => addDays(monday, i));
}
