import { describe, expect, it } from "vitest";
import type { Actor } from "@/lib/access";
import { homeFor, pickActor } from "@/lib/auth/resolve";

const a: Actor = { kind: "staff", role: "trainer", userId: "u", gymId: "g1", staffId: "s", name: "T" };
const b: Actor = { kind: "staff", role: "owner", userId: "u", gymId: "g2", staffId: "s2", name: "T" };
const m: Actor = { kind: "member", role: "member", userId: "u", gymId: "g3", memberId: "m", name: "T" };

describe("pickActor", () => {
  it("prefers the gym chosen in the cookie when the user belongs to it", () => expect(pickActor([a, b, m], "any", "g2")).toBe(b));
  it("ignores a cookie for a gym the user doesn't belong to", () => expect(pickActor([a, b], "any", "other")).toBe(a));
  it("filters by kind", () => {
    expect(pickActor([a, m], "member")).toBe(m);
    expect(pickActor([m], "staff")).toBeNull();
  });
  it("sends staff to /gym and members to /me", () => {
    expect(homeFor(a)).toBe("/gym");
    expect(homeFor(m)).toBe("/me");
  });
});
