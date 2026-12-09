import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { DEFAULT_HOURS, describeDay, hoursSchema, readHours } from "@/lib/gym-setup/hours";
import {
  EQUIPMENT_ITEMS,
  EQUIPMENT_KEYS,
  ITEM_BY_KEY,
  LIBRARY,
  PRESETS,
  canDo,
  capabilities,
  coverage,
  mergeHave,
  parseEquipmentList,
  searchEquipment,
} from "@/lib/gym-setup/equipment";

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

describe("equipment catalogue", () => {
  const LEGACY = ["dumbbell", "barbell", "kettlebell", "plate", "trap_bar", "landmine", "rack", "bench", "pull_up_bar", "cable", "box", "trx", "wall", "band", "miniband", "foam_roller", "dowel", "slant_board"];

  it("has unique keys and readable names", () => {
    expect(new Set(EQUIPMENT_KEYS).size).toBe(EQUIPMENT_KEYS.length);
    expect(EQUIPMENT_KEYS.length).toBeGreaterThan(150);
    for (const i of EQUIPMENT_ITEMS) {
      expect(i.key, i.key).toMatch(/^[a-z0-9_]+$/);
      expect(i.name.length, i.key).toBeGreaterThan(1);
    }
    const names = EQUIPMENT_ITEMS.map((i) => i.name.toLowerCase());
    expect(new Set(names).size).toBe(names.length);
  });
  it("has a picture file for every item that points to one, and one for every machine", () => {
    for (const i of EQUIPMENT_ITEMS.filter((x) => x.image)) {
      expect(i.image, i.key).toMatch(/^\/equipment\/[a-z0-9_]+\.webp$/);
      expect(existsSync(join(process.cwd(), "public", i.image!)), i.key).toBe(true);
    }
    for (const g of ["cardio", "selectorised", "plate_loaded", "cable", "racks_benches"]) {
      for (const i of EQUIPMENT_ITEMS.filter((x) => x.group === g)) expect(i.image, i.key).not.toBeNull();
    }
  });
  it("keeps every key saved before the catalogue, so old rows still load", () => {
    for (const k of LEGACY) expect(ITEM_BY_KEY.has(k), k).toBe(true);
  });
  it("gives every capability the exercise library needs", () => {
    const needed = new Set(LIBRARY.flatMap((e) => e.equipment.filter((q) => !q.endsWith("_optional")).flatMap((q) => q.split("_or_"))));
    const given = capabilities(EQUIPMENT_KEYS);
    for (const k of needed) expect(given.has(k), k).toBe(true);
  });
  it("has presets that only name real items with sane counts", () => {
    expect(PRESETS.length).toBeGreaterThanOrEqual(4);
    for (const p of PRESETS) {
      for (const [k, q] of Object.entries(p.items)) {
        expect(ITEM_BY_KEY.has(k), `${p.id}: ${k}`).toBe(true);
        if (q !== null) expect(q, `${p.id}: ${k}`).toBeGreaterThanOrEqual(1);
        if (q !== null) expect(ITEM_BY_KEY.get(k)!.unit, `${p.id}: ${k} has a count but no unit`).not.toBeNull();
      }
    }
  });
  it("understands 'or' and 'optional'", () => {
    expect(canDo(["trx"], { equipment: ["rack_or_trx"] })).toBe(true);
    expect(canDo([], { equipment: ["bench_optional"] })).toBe(true);
    expect(canDo(["rack"], { equipment: ["barbell", "rack"] })).toBe(false);
  });
  it("maps items to capabilities", () => {
    expect([...capabilities(["power_rack"])].sort()).toEqual(["pull_up_bar", "rack"]);
    expect(capabilities(["treadmill"]).size).toBe(0);
    expect(capabilities(["smith_machine", "adjustable_bench"])).toEqual(new Set(["rack", "bench"]));
  });
  it("counts available exercises", () => {
    const none = coverage([]);
    const all = coverage(EQUIPMENT_KEYS);
    expect(all.available).toBe(all.total);
    expect(none.available).toBeGreaterThan(0); // bodyweight exercises need nothing
    expect(none.available).toBeLessThan(none.total);
  });
});

describe("equipment search", () => {
  const top = (q: string) => searchEquipment(q)[0]?.key;
  it("finds items by the names gym owners use", () => {
    expect(top("hex bar")).toBe("trap_bar");
    expect(top("butterfly")).toBe("pec_deck");
    expect(top("FID")).toBe("adjustable_bench");
    expect(top("assault bike")).toBe("air_bike");
    expect(top("cross trainer")).toBe("elliptical");
    expect(top("magic circle")).toBe("pilates_ring");
    expect(top("VKR")).toBe("captains_chair");
    expect(top("smith")).toBe("smith_machine");
    expect(top("treadmil")).toBe("treadmill");
  });
  it("returns nothing for an empty query", () => {
    expect(searchEquipment("  ")).toEqual([]);
  });
});

describe("pasted equipment lists", () => {
  it("matches lines and picks up counts", () => {
    const rows = parseEquipmentList([
      "Treadmill x 6",
      "Spinning bike - 10 nos",
      "Hammer Strength ISO-Lateral Chest Press",
      "Dumbbells 2.5 to 40 kg, 16 pairs",
      "45 degree leg press",
      "FID bench 4",
      "Qty: 3 Kettlebells",
      "Moon gravity simulator",
    ].join("\n"));
    const got = rows.map((r) => [r.item?.key ?? null, r.quantity]);
    expect(got).toEqual([
      ["treadmill", 6],
      ["spin_bike", 10],
      ["plate_chest_press", null],
      ["dumbbell", 16],
      ["leg_press_45", null],
      ["adjustable_bench", 4],
      ["kettlebell", 3],
      [null, null],
    ]);
  });
  it("merges without losing counts", () => {
    expect(mergeHave([{ key: "treadmill", quantity: 4 }], [{ key: "treadmill", quantity: null }, { key: "rower", quantity: 2 }])).toEqual([
      { key: "treadmill", quantity: 4 },
      { key: "rower", quantity: 2 },
    ]);
    expect(mergeHave([{ key: "treadmill", quantity: 4 }], [{ key: "treadmill", quantity: 6 }])).toEqual([{ key: "treadmill", quantity: 6 }]);
  });
});
