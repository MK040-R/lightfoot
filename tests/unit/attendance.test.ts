import { describe, expect, it } from "vitest";
import { attendanceStats, weekOf } from "@/lib/attendance/stats";
import { checkInVerdict, distanceM } from "@/lib/attendance/geo";
import { ageOn, identitySchema, readEmergency } from "@/lib/profile/identity";
import { safeJoinPath } from "@/lib/join/next";

describe("weeks", () => {
  it("weeks start on Monday", () => {
    expect(weekOf("2026-12-09")).toBe("2026-12-07"); // Wednesday
    expect(weekOf("2026-12-07")).toBe("2026-12-07"); // Monday
    expect(weekOf("2026-12-13")).toBe("2026-12-07"); // Sunday
  });
});

describe("attendance stats", () => {
  const today = "2026-12-09"; // Wednesday
  it("empty", () => {
    const s = attendanceStats([], today);
    expect(s).toMatchObject({ lastVisit: null, daysSinceLast: null, thisWeek: 0, perWeek: 0, weekStreak: 0, total: 0 });
    expect(s.weeks).toHaveLength(8);
  });
  it("counts this week, last visit, duplicates and future days ignored", () => {
    const s = attendanceStats(["2026-12-08", "2026-12-08", "2026-12-07", "2026-12-20"], today);
    expect(s).toMatchObject({ lastVisit: "2026-12-08", daysSinceLast: 1, thisWeek: 2, total: 2 });
    expect(s.weeks.at(-1)).toEqual({ start: "2026-12-07", count: 2 });
  });
  it("week streak: weeks in a row at 2+ visits; an unfinished week below 2 doesn't break it", () => {
    const visits = ["2026-11-17", "2026-11-19", "2026-11-24", "2026-11-26", "2026-12-01", "2026-12-03", "2026-12-08"];
    expect(attendanceStats(visits, today).weekStreak).toBe(3);
    expect(attendanceStats([...visits, "2026-12-09"], today).weekStreak).toBe(4);
    // a gap week breaks it
    expect(attendanceStats(["2026-11-17", "2026-11-19", "2026-12-01", "2026-12-03"], today).weekStreak).toBe(1);
  });
  it("per week averages the last 4 full weeks plus this week so far", () => {
    // 8 visits across 4 full weeks, none yet this week (Wednesday = 3/7 of a week)
    const visits = ["2026-11-09", "2026-11-11", "2026-11-16", "2026-11-18", "2026-11-23", "2026-11-25", "2026-11-30", "2026-12-02"];
    expect(attendanceStats(visits, today).perWeek).toBe(1.8);
    expect(attendanceStats(visits, "2026-12-13").perWeek).toBe(1.6); // Sunday: 5 weeks
  });
});

describe("check-in location", () => {
  const gym = { latitude: 18.5204, longitude: 73.8567 }; // Pune
  const at = (dLatM: number, accuracy = 10) => ({ latitude: gym.latitude + dLatM / 111_195, longitude: gym.longitude, accuracy });
  it("distance is about right", () => {
    expect(Math.round(distanceM(gym, at(100)))).toBe(100);
  });
  it("inside the radius passes; far away fails", () => {
    expect(checkInVerdict(gym, at(120))).toMatchObject({ ok: true, distanceM: 120 });
    expect(checkInVerdict(gym, at(400))).toMatchObject({ ok: false, reason: "too_far" });
  });
  it("allows for GPS accuracy, but only up to the cap", () => {
    expect(checkInVerdict(gym, at(200, 60)).ok).toBe(true); // 200 − 60 ≤ 150
    expect(checkInVerdict(gym, at(240, 2000)).ok).toBe(true); // 240 − 100 cap ≤ 150
    expect(checkInVerdict(gym, at(300, 2000)).ok).toBe(false); // 300 − 100 > 150
  });
  it("no pin, or a junk reading, fails", () => {
    expect(checkInVerdict({ latitude: null, longitude: null }, at(0))).toMatchObject({ ok: false, reason: "no_gym_pin" });
    expect(checkInVerdict(gym, { latitude: NaN, longitude: 1, accuracy: 5 })).toMatchObject({ ok: false, reason: "bad_reading" });
    expect(checkInVerdict(gym, { latitude: 1, longitude: 1, accuracy: -1 })).toMatchObject({ ok: false, reason: "bad_reading" });
  });
});

describe("identity", () => {
  const today = "2026-12-09";
  const parse = (v: Record<string, unknown>) => identitySchema(today).safeParse(v);
  it("age in whole years", () => {
    expect(ageOn("1990-12-09", today)).toBe(36);
    expect(ageOn("1990-12-10", today)).toBe(35);
  });
  it("blank fields clear values", () => {
    expect(parse({ dateOfBirth: "", gender: "", emergencyName: "", emergencyPhone: "", emergencyRelation: "" }).data).toEqual({ dateOfBirth: null, gender: null, emergency: null });
  });
  it("normalises the emergency phone and needs both name and phone", () => {
    expect(parse({ emergencyName: " Meena  Rao ", emergencyPhone: "98220 41187", emergencyRelation: "Spouse" }).data?.emergency)
      .toEqual({ name: "Meena Rao", phone: "+919822041187", relation: "Spouse" });
    expect(parse({ emergencyName: "Meena" }).success).toBe(false);
    expect(parse({ emergencyPhone: "9822041187" }).success).toBe(false);
    expect(parse({ emergencyName: "Meena", emergencyPhone: "12345" }).success).toBe(false);
  });
  it("rejects future, too-young and unknown values", () => {
    expect(parse({ dateOfBirth: "2027-01-01" }).success).toBe(false);
    expect(parse({ dateOfBirth: "2020-01-01" }).success).toBe(false);
    expect(parse({ gender: "robot" }).success).toBe(false);
    expect(parse({ dateOfBirth: "1990-05-01", gender: "female" }).data).toMatchObject({ dateOfBirth: "1990-05-01", gender: "female" });
  });
  it("reads stored emergency JSON defensively", () => {
    expect(readEmergency(null)).toBeNull();
    expect(readEmergency({ name: "A" })).toBeNull();
    expect(readEmergency({ name: "A", phone: "+919822041187" })).toEqual({ name: "A", phone: "+919822041187", relation: null });
  });
});

describe("sign-in return path", () => {
  it("allows a gym's check-in link", () => {
    expect(safeJoinPath("/check-in/iron-republic")).toBe("/check-in/iron-republic");
    expect(safeJoinPath("/check-in/../gym")).toBeNull();
  });
});
