import { describe, expect, it } from "vitest";
import { DEFAULT_HOURS } from "@/lib/gym-setup/hours";
import { at, freeStarts, hhmm, repeatDays, showTime, trainerHours, weekStart, weekdayOf, withinHours } from "@/lib/pt/slots";

describe("PT slot maths", () => {
  it("weekdays and week starts use India calendar days", () => {
    expect(weekdayOf("2026-12-09")).toBe("wed");
    expect(weekdayOf("2026-12-13")).toBe("sun");
    expect(weekStart("2026-12-13")).toBe("2026-12-07");
    expect(weekStart("2026-12-07")).toBe("2026-12-07");
  });

  it("times round-trip through India time", () => {
    const d = at("2026-12-09", "07:30")!;
    expect(d.toISOString()).toBe("2026-12-09T02:00:00.000Z");
    expect(hhmm(d)).toBe("07:30");
    expect(showTime(d)).toBe("7:30 am");
    expect(showTime(at("2026-12-09", "18:00")!)).toBe("6 pm");
    expect(at("2026-12-09", "25:00")).toBeNull();
  });

  it("a trainer's own hours win; otherwise the gym's", () => {
    const own = { ...DEFAULT_HOURS, mon: [["06:00", "09:00"]] };
    expect(trainerHours(own, DEFAULT_HOURS)?.mon).toEqual([["06:00", "09:00"]]);
    expect(trainerHours({}, DEFAULT_HOURS)?.mon).toEqual(DEFAULT_HOURS.mon);
    expect(trainerHours({}, {})).toBeNull();
  });

  it("free starts skip busy time, too-early times and sessions that would overrun the shift", () => {
    const hours = { ...DEFAULT_HOURS, wed: [["06:00", "09:00"]] as [string, string][] } as typeof DEFAULT_HOURS;
    const busy = [{ start: at("2026-12-09", "07:00")!, end: at("2026-12-09", "08:00")! }];
    const starts = freeStarts("2026-12-09", hours, 60, busy, at("2026-12-09", "06:15")!);
    expect(starts.map(hhmm)).toEqual(["08:00"]); // 06:30 clashes (ends 07:30), 07:xx busy, 08:30 overruns 09:00
    const all = freeStarts("2026-12-09", hours, 60, [], at("2026-12-09", "00:00")!);
    expect(all.map(hhmm)).toEqual(["06:00", "06:30", "07:00", "07:30", "08:00"]);
  });

  it("withinHours checks the whole session fits a shift", () => {
    const hours = { ...DEFAULT_HOURS, wed: [["06:00", "09:00"]] as [string, string][] } as typeof DEFAULT_HOURS;
    expect(withinHours(at("2026-12-09", "08:00")!, 60, hours)).toBe(true);
    expect(withinHours(at("2026-12-09", "08:30")!, 60, hours)).toBe(false);
  });

  it("repeat weekly: chosen weekdays from the first day, for n weeks", () => {
    expect(repeatDays("2026-12-09", ["mon", "wed", "fri"], 2)).toEqual(["2026-12-09", "2026-12-11", "2026-12-14", "2026-12-16", "2026-12-18"]);
    expect(repeatDays("2026-12-09", [], 3)).toEqual(["2026-12-09"]);
  });
});
