import { addDays, atIndiaTime, indiaDay } from "@/lib/members/dates";

/** Pure helpers behind the owner dashboard: periods, daily buckets, change against last period. */

export const RANGES = [7, 30, 90] as const;
export type RangeDays = (typeof RANGES)[number];

export function parseRange(s: string | undefined): RangeDays {
  const n = Number(s);
  return (RANGES as readonly number[]).includes(n) ? (n as RangeDays) : 30;
}

/** The last `days` India days ending today, and the same length just before it. Instants in UTC. */
export function periods(days: number, now: Date) {
  const today = indiaDay(now);
  const firstDay = addDays(today, -(days - 1));
  const prevFirstDay = addDays(firstDay, -days);
  return {
    firstDay,
    lastDay: today,
    from: atIndiaTime(firstDay, 0),
    to: atIndiaTime(addDays(today, 1), 0),
    prevFrom: atIndiaTime(prevFirstDay, 0),
    prevTo: atIndiaTime(firstDay, 0),
  };
}

/** Count of instants per India day, for every day from firstDay for `days` days (zeros included). */
export function dailyCounts(ats: Date[], firstDay: string, days: number): { day: string; n: number }[] {
  const out = Array.from({ length: days }, (_, i) => ({ day: addDays(firstDay, i), n: 0 }));
  const idx = new Map(out.map((d, i) => [d.day, i]));
  for (const at of ats) {
    const i = idx.get(indiaDay(at));
    if (i !== undefined) out[i].n++;
  }
  return out;
}

export type Delta = { now: number; before: number; change: number | null };

/** Change in percent against the previous period; null when there's nothing to compare with. */
export function delta(now: number, before: number): Delta {
  return { now, before, change: before === 0 ? null : Math.round(((now - before) / before) * 100) };
}
