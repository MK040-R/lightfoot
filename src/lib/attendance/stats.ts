import { RULES } from "@/config/rules";
import { addDays } from "@/lib/members/dates";

/**
 * Attendance numbers from a member's visit days (India calendar days, YYYY-MM-DD).
 * Pure functions: no database, so the rules are easy to test and to explain.
 *
 * Weeks run Monday to Sunday, India time. The week streak counts weeks in a row with at least
 * RULES.checkIn.streakMinVisitsPerWeek visits. The current week never breaks a streak while it is
 * still running: it only adds to it once the member reaches the minimum.
 */

/** Monday of the week a day falls in. */
export function weekOf(day: string): string {
  const dow = new Date(day + "T00:00:00Z").getUTCDay(); // 0 = Sunday
  return addDays(day, -((dow + 6) % 7));
}

export type AttendanceStats = {
  lastVisit: string | null;
  daysSinceLast: number | null;
  thisWeek: number;
  perWeek: number; // average visits per week over the last 4 full weeks plus this one, rounded to 1 decimal
  weekStreak: number;
  last30: number;
  total: number;
  weeks: { start: string; count: number }[]; // the last 8 weeks, oldest first, this week last
};

const DAY_MS = 86_400_000;
const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / DAY_MS);

export function attendanceStats(visitDays: string[], today: string, minPerWeek: number = RULES.checkIn.streakMinVisitsPerWeek): AttendanceStats {
  const days = [...new Set(visitDays)].filter((d) => d <= today).sort();
  const byWeek = new Map<string, number>();
  for (const d of days) byWeek.set(weekOf(d), (byWeek.get(weekOf(d)) ?? 0) + 1);

  const thisWeekStart = weekOf(today);
  const weeks = Array.from({ length: 8 }, (_, i) => {
    const start = addDays(thisWeekStart, -7 * (7 - i));
    return { start, count: byWeek.get(start) ?? 0 };
  });

  let weekStreak = 0;
  let w = thisWeekStart;
  if ((byWeek.get(w) ?? 0) >= minPerWeek) weekStreak++;
  for (w = addDays(w, -7); (byWeek.get(w) ?? 0) >= minPerWeek; w = addDays(w, -7)) weekStreak++;

  // Last 4 full weeks plus the days of this week so far.
  const windowStart = addDays(thisWeekStart, -28);
  const inWindow = days.filter((d) => d >= windowStart).length;
  const windowWeeks = 4 + (daysBetween(thisWeekStart, today) + 1) / 7;

  const lastVisit = days.at(-1) ?? null;
  return {
    lastVisit,
    daysSinceLast: lastVisit ? daysBetween(lastVisit, today) : null,
    thisWeek: byWeek.get(thisWeekStart) ?? 0,
    perWeek: Math.round((inWindow / windowWeeks) * 10) / 10,
    weekStreak,
    last30: days.filter((d) => d > addDays(today, -30)).length,
    total: days.length,
    weeks,
  };
}
