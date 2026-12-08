import { describe, expect, it } from "vitest";
import { DEFAULT_HOURS, describeDay, hoursSchema, readHours } from "@/lib/gym-setup/hours";
import { EQUIPMENT, EQUIPMENT_GROUPS, LIBRARY, canDo, coverage } from "@/lib/gym-setup/equipment";

describe("opening hours", () => {
  it("accepts two shifts and closed days", () => {
    expect(hoursSchema.safeParse(DEFAULT_HOURS).success).toBe(true);
    expect(readHours({ ...DEFAULT_HOURS, sun: [] })?.sun).toEqual([]);
  });
  it("refuses closing before opening, overlapping shifts and a third shift", () => {
    expect(hoursSchema.safeParse({ ...DEFAULT_HOURS, mon: [["11:00", "05:30"]] }).success).toBe(false);
    expect(hoursSchema.safeParse({ ...DEFAULT_HOURS, mon: [["05:30", "12:00"], ["11:00", "22:00"]] }).success).toBe(false);
    expect(hoursSchema.safeParse({ ...DEFAULT_HOURS, mon: [["05:00", "06:00"], ["07:00", "08:00"], ["09:00", "10:00"]] }).success).toBe(false);
    expect(hoursSchema.safeParse({ ...DEFAULT_HOURS, mon: [["5:30", "11:00"]] }).success).toBe(false);
  });
  it("treats the empty default as not set", () => {
    expect(readHours({})).toBeNull();
  });
  it("describes a day", () => {
    expect(describeDay([["05:30", "11:00"], ["16:00", "22:00"]])).toBe("5:30 am to 11 am, 4 pm to 10 pm");
    expect(describeDay([])).toBe("Closed");
  });
});

describe("equipment", () => {
  it("covers every piece of kit the library asks for", () => {
    const needed = new Set(LIBRARY.flatMap((e) => e.equipment.filter((q) => !q.endsWith("_optional")).flatMap((q) => q.split("_or_"))));
    for (const k of needed) expect(EQUIPMENT, k).toHaveProperty(k);
    expect(EQUIPMENT_GROUPS.flatMap(([, ks]) => ks).sort()).toEqual(Object.keys(EQUIPMENT).sort());
  });
  it("understands 'or' and 'optional'", () => {
    expect(canDo(["trx"], { equipment: ["rack_or_trx"] })).toBe(true);
    expect(canDo([], { equipment: ["bench_optional"] })).toBe(true);
    expect(canDo(["rack"], { equipment: ["barbell", "rack"] })).toBe(false);
  });
  it("counts available exercises", () => {
    const none = coverage([]);
    const all = coverage(Object.keys(EQUIPMENT));
    expect(all.available).toBe(all.total);
    expect(none.available).toBeGreaterThan(0); // bodyweight exercises need nothing
    expect(none.available).toBeLessThan(none.total);
  });
});
