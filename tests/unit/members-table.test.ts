import { describe, expect, it } from "vitest";
import { memberCode } from "@/lib/members/format";
import { DEFAULT_COLUMNS, defaultColumns, endingSoon, firstDir, matches, retestOverdue, sortRows, toCsv, type MemberRow } from "@/lib/members/table";

const row = (p: Partial<MemberRow>): MemberRow => ({
  id: p.name ?? "x", code: "IR-0001", no: 1, name: "X", phone: "+919800000001", status: "active",
  trainerId: null, trainerName: null, joinedOn: null, plan: null, pt: false, ptLeft: null, endsOn: null, trialEndsOn: null,
  duePaise: 0, lastVisit: null, perWeek: 0, streak: 0, lastTest: null, retestDue: null, nextSession: null, workout: null, ...p,
});

describe("member IDs", () => {
  it("are the gym prefix and a zero-padded number", () => {
    expect(memberCode("IR", 42)).toBe("IR-0042");
    expect(memberCode("IR", 12345)).toBe("IR-12345");
    expect(memberCode("", 7)).toBe("LF-0007");
  });
});

describe("members table", () => {
  const a = row({ name: "Asha", no: 3, code: "IR-0003", phone: "+919822041187", lastVisit: "2026-12-01", duePaise: 0 });
  const b = row({ name: "Bilal", no: 1, code: "IR-0001", lastVisit: null, duePaise: 50000 });
  const c = row({ name: "Chitra", no: 2, code: "IR-0002", lastVisit: "2026-12-08", duePaise: 120000 });

  it("sorts either way and keeps empty values last", () => {
    expect(sortRows([a, b, c], { key: "code", dir: "asc" }).map((r) => r.name)).toEqual(["Bilal", "Chitra", "Asha"]);
    expect(sortRows([a, b, c], { key: "lastVisit", dir: "desc" }).map((r) => r.name)).toEqual(["Chitra", "Asha", "Bilal"]);
    expect(sortRows([a, b, c], { key: "lastVisit", dir: "asc" }).map((r) => r.name)).toEqual(["Asha", "Chitra", "Bilal"]);
    expect(sortRows([a, b, c], { key: "duePaise", dir: firstDir("duePaise") }).map((r) => r.name)).toEqual(["Chitra", "Bilal", "Asha"]);
  });

  it("sorts at-risk members first by status", () => {
    const r = row({ name: "Risky", status: "at_risk" });
    expect(sortRows([a, r], { key: "status", dir: "asc" })[0]!.name).toBe("Risky");
  });

  it("finds by name, phone digits or member ID", () => {
    expect(matches(a, "ash")).toBe(true);
    expect(matches(a, "41187")).toBe(true);
    expect(matches(a, "IR-0003")).toBe(true);
    expect(matches(a, "ir0003")).toBe(true);
    expect(matches(a, "3")).toBe(true);
    expect(matches(a, "0003")).toBe(true);
    expect(matches(b, "3")).toBe(false);
    expect(matches(a, "")).toBe(true);
  });

  it("flags memberships ending within a week and overdue re-tests", () => {
    expect(endingSoon(row({ endsOn: "2026-12-15" }), "2026-12-09")).toBe(true);
    expect(endingSoon(row({ endsOn: "2026-12-17" }), "2026-12-09")).toBe(false);
    expect(endingSoon(row({ trialEndsOn: "2026-12-10" }), "2026-12-09")).toBe(true);
    expect(retestOverdue(row({ retestDue: "2026-12-08" }), "2026-12-09")).toBe(true);
    expect(retestOverdue(row({ retestDue: null }), "2026-12-09")).toBe(false);
  });

  it("exports CSV with a BOM, quoted cells and no spreadsheet formulas", () => {
    const evil = row({ name: '=HYPERLINK("x")', no: 9, code: "IR-0009" });
    const csv = toCsv([evil, a], ["code", "name"], (r, k) => String(r[k] ?? ""));
    expect(csv.startsWith("﻿")).toBe(true);
    const lines = csv.slice(1).trim().split("\r\n");
    expect(lines[0]).toBe('"Member ID","Name"');
    expect(lines[1]).toBe('"IR-0009","\'=HYPERLINK(""x"")"');
    expect(lines[2]).toBe('"IR-0003","Asha"');
  });

  it("shows the columns asked for by default", () => {
    expect(DEFAULT_COLUMNS).toEqual(expect.arrayContaining(["code", "name", "joinedOn", "plan", "pt", "lastTest"]));
  });
});

describe("trainer columns", () => {
  it("trainers start with sessions and plans; owners keep their defaults", () => {
    expect(defaultColumns(false)).toEqual(expect.arrayContaining(["nextSession", "workout"]));
    expect(defaultColumns(false)).not.toContain("trainerName");
    expect(defaultColumns(true)).toEqual(DEFAULT_COLUMNS);
  });
  it("next session sorts soonest first with unbooked last", () => {
    const rows = [row({ name: "B", nextSession: "2026-12-11T01:30:00.000Z" }), row({ name: "C" }), row({ name: "A", nextSession: "2026-12-09T12:30:00.000Z" })];
    expect(sortRows(rows, { key: "nextSession", dir: "asc" }).map((r) => r.name)).toEqual(["A", "B", "C"]);
  });
});
