import { z } from "zod";

/**
 * Opening hours, stored on gyms.hours. Many Indian gyms run a morning and an evening shift,
 * so each day holds up to two time ranges; an empty list means closed that day.
 * Times are India time, "HH:MM" 24-hour.
 */
export const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
export type Day = (typeof DAYS)[number];
export const DAY_LABEL: Record<Day, string> = { mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday" };

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use a time like 05:30");
const range = z.tuple([time, time]).refine(([a, b]) => a < b, "Closing time must be after opening time");
const day = z.array(range).max(2, "At most two shifts a day").refine(
  (r) => r.length < 2 || r[0]![1] <= r[1]![0],
  "The evening shift must start after the morning shift ends",
);
export const hoursSchema = z.object(Object.fromEntries(DAYS.map((d) => [d, day])) as Record<Day, typeof day>);
export type Hours = z.infer<typeof hoursSchema>;

export const DEFAULT_HOURS: Hours = {
  mon: [["05:30", "11:00"], ["16:00", "22:00"]],
  tue: [["05:30", "11:00"], ["16:00", "22:00"]],
  wed: [["05:30", "11:00"], ["16:00", "22:00"]],
  thu: [["05:30", "11:00"], ["16:00", "22:00"]],
  fri: [["05:30", "11:00"], ["16:00", "22:00"]],
  sat: [["05:30", "11:00"], ["16:00", "22:00"]],
  sun: [["06:00", "11:00"]],
};

/** Stored hours, or null if never set (the column defaults to {}). */
export function readHours(value: unknown): Hours | null {
  const parsed = hoursSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

function fmt(t: string) {
  const [h, m] = t.split(":").map(Number) as [number, number];
  const ampm = h < 12 ? "am" : "pm";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return m === 0 ? `${h12} ${ampm}` : `${h12}:${String(m).padStart(2, "0")} ${ampm}`;
}

/** "5:30 am to 11 am, 4 pm to 10 pm" or "Closed". */
export function describeDay(ranges: Hours[Day]): string {
  return ranges.length ? ranges.map(([a, b]) => `${fmt(a)} to ${fmt(b)}`).join(", ") : "Closed";
}
