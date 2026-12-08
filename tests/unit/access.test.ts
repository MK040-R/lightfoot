import { describe, expect, it } from "vitest";
import { can, memberScope, type Actor } from "@/lib/access";

const owner: Actor = { kind: "staff", role: "owner", userId: "u1", gymId: "g", staffId: "s1", name: "O" };
const trainer: Actor = { kind: "staff", role: "trainer", userId: "u2", gymId: "g", staffId: "s2", name: "T" };
const member: Actor = { kind: "member", role: "member", userId: "u3", gymId: "g", memberId: "m1", name: "M" };

describe("memberScope", () => {
  it("owner: whole gym", () => expect(memberScope(owner)).toEqual({}));
  it("trainer: assigned members only", () => expect(memberScope(trainer)).toEqual({ trainerId: "s2" }));
  it("member: self only", () => expect(memberScope(member)).toEqual({ id: "m1" }));
});

describe("can", () => {
  it("only owners change gym settings, staff, import and see sales", () => {
    for (const p of ["gym.settings", "staff.manage", "members.import", "sales.view", "dashboard.view"] as const) {
      expect(can(owner, p)).toBe(true);
      expect(can(trainer, p)).toBe(false);
      expect(can(member, p)).toBe(false);
    }
  });
  it("trainers can run tests and reset member passwords; members can't", () => {
    expect(can(trainer, "tests.run")).toBe(true);
    expect(can(trainer, "member.resetPassword")).toBe(true);
    expect(can(member, "tests.run")).toBe(false);
    expect(can(member, "member.resetPassword")).toBe(false);
  });
});
