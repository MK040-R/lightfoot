import { describe, expect, it } from "vitest";
import { contentSchema, doseText, knownRef, pickerOptions } from "@/lib/plans/content";

describe("plan content", () => {
  it("the picker follows the gym's equipment, and shows everything when none is set", () => {
    const none = pickerOptions([]);
    expect(none.every((o) => o.available)).toBe(true);
    expect(none.some((o) => o.ref === "eq:leg_press_45")).toBe(true);
    const some = pickerOptions(["dumbbell", "leg_press_45"]);
    const by = (ref: string) => some.find((o) => o.ref === ref);
    expect(by("lib:goblet_squat")?.available).toBe(true);
    expect(by("lib:back_squat")?.available).toBe(false);
    expect(by("eq:leg_press_45")).toMatchObject({ group: "Machines", available: true });
    expect(by("eq:pec_deck")).toBeUndefined();
    expect(some.findIndex((o) => !o.available)).toBeGreaterThan(some.findLastIndex((o) => o.available));
  });
  it("dose text and refs", () => {
    expect(doseText({ sets: 3, reps: "8-12", restS: 90, perSide: false })).toBe("3 × 8-12 · rest 90 s");
    expect(doseText({ sets: null, reps: "10 min", restS: null, perSide: false })).toBe("10 min");
    expect(doseText({ sets: 2, reps: "8", restS: null, perSide: true })).toBe("2 × 8 each side");
    expect(knownRef("lib:goblet_squat") && knownRef("eq:treadmill") && knownRef("custom")).toBe(true);
    expect(knownRef("lib:nope") || knownRef("eq:nope")).toBe(false);
  });
  it("content needs at least one exercise and caps sizes", () => {
    expect(contentSchema.safeParse({ days: [] }).success).toBe(false);
    const item = { ref: "custom", name: "Walk", sets: null, reps: "20 min", restS: null, perSide: false, note: "" };
    expect(contentSchema.safeParse({ days: [{ name: "A", items: [item] }] }).success).toBe(true);
    expect(contentSchema.safeParse({ days: [{ name: "A", items: Array(21).fill(item) }] }).success).toBe(false);
  });
});
