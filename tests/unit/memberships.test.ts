import { describe, expect, it } from "vitest";
import { parseRupees, rupees, upiAmount } from "@/lib/memberships/money";
import { allocate, daysInclusive, dueFor, endFor, impliedStatus, planFreeze, planUnfreeze, renewalStart, stateOn, summarise, type SubRow } from "@/lib/memberships/state";
import { collectFor, upiUri } from "@/lib/payments/collect";
import { receiptText } from "@/lib/memberships/receipt";

const D = (s: string) => new Date(s + "T00:00:00Z");
const sub = (p: Omit<Partial<SubRow>, "startsOn" | "endsOn"> & { startsOn: string; endsOn: string }): SubRow => ({
  id: p.id ?? "s1", planId: p.planId === undefined ? "plan" : p.planId, packageId: p.packageId ?? null,
  status: p.status ?? "active", pricePaise: p.pricePaise ?? 450000, sessionsTotal: p.sessionsTotal ?? null, sessionsUsed: p.sessionsUsed ?? 0,
  frozenFrom: p.frozenFrom ?? null, frozenUntil: p.frozenUntil ?? null, frozenDays: p.frozenDays ?? 0,
  ...{ startsOn: D(p.startsOn), endsOn: D(p.endsOn) },
} as SubRow);

describe("money", () => {
  it("formats and parses rupees", () => {
    expect(rupees(150000)).toBe("₹1,500");
    expect(rupees(12345678)).toBe("₹1,23,456.78");
    expect(rupees(100000000)).toBe("₹10,00,000");
    expect(parseRupees("1,500")).toBe(150000);
    expect(parseRupees("₹ 1500.5")).toBe(150050);
    expect(parseRupees("0")).toBe(0);
    for (const bad of ["", "-5", "1.234", "abc", "1e5"]) expect(parseRupees(bad)).toBeNull();
    expect(upiAmount(150050)).toBe("1500.50");
  });
});

describe("dates and states", () => {
  it("end dates are inclusive", () => {
    expect(endFor("2026-12-09", 30)).toBe("2027-01-07");
    expect(daysInclusive("2026-12-09", "2026-12-09")).toBe(1);
  });

  it("knows where a subscription stands", () => {
    const s = sub({ startsOn: "2026-12-10", endsOn: "2027-01-08" });
    expect(stateOn(s, "2026-12-09")).toBe("upcoming");
    expect(stateOn(s, "2026-12-10")).toBe("active");
    expect(stateOn(s, "2027-01-08")).toBe("active");
    expect(stateOn(s, "2027-01-09")).toBe("ended");
    expect(stateOn({ ...s, frozenFrom: D("2026-12-20"), frozenUntil: D("2026-12-25") }, "2026-12-22")).toBe("frozen");
    expect(stateOn({ ...s, status: "cancelled" }, "2026-12-20")).toBe("cancelled");
    const pt = sub({ planId: null, packageId: "pk", sessionsTotal: 12, sessionsUsed: 12, startsOn: "2026-12-01", endsOn: "2027-01-15" });
    expect(stateOn(pt, "2026-12-20")).toBe("ended");
  });

  it("renewals start the day after the latest membership, or today if lapsed", () => {
    const cur = sub({ startsOn: "2026-12-01", endsOn: "2026-12-30" });
    expect(renewalStart([cur], "2026-12-09")).toBe("2026-12-31");
    expect(renewalStart([cur], "2027-01-05")).toBe("2027-01-05");
    expect(renewalStart([], "2026-12-09")).toBe("2026-12-09");
    expect(renewalStart([{ ...cur, status: "cancelled" }], "2026-12-09")).toBe("2026-12-09");
  });
});

describe("dues", () => {
  const s = sub({ id: "a", startsOn: "2026-12-01", endsOn: "2027-02-28", pricePaise: 450000 });
  it("counts only paid payments", () => {
    const pays = [
      { subscriptionId: "a", amountPaise: 200000, status: "paid" },
      { subscriptionId: "a", amountPaise: 100000, status: "pending" },
      { subscriptionId: "a", amountPaise: 50000, status: "void" },
    ];
    expect(dueFor(s, pays)).toBe(250000);
    expect(dueFor({ ...s, status: "cancelled" }, pays)).toBe(0);
  });
  it("splits a payment oldest first and refuses overpaying", () => {
    expect(allocate(500000, [{ subId: "a", duePaise: 450000 }, { subId: "b", duePaise: 100000 }])).toEqual([{ subId: "a", amountPaise: 450000 }, { subId: "b", amountPaise: 50000 }]);
    expect(allocate(600000, [{ subId: "a", duePaise: 450000 }])).toBeNull();
  });
  it("summarises membership, PT and dues", () => {
    const cur = sub({ id: "a", startsOn: "2026-12-01", endsOn: "2026-12-30" });
    const next = sub({ id: "b", startsOn: "2026-12-31", endsOn: "2027-01-29", pricePaise: 150000 });
    const pt = sub({ id: "c", planId: null, packageId: "pk", sessionsTotal: 12, sessionsUsed: 3, startsOn: "2026-12-01", endsOn: "2027-01-14", pricePaise: 1200000 });
    const r = summarise([cur, next, pt], [{ subscriptionId: "a", amountPaise: 450000, status: "paid" }], "2026-12-09");
    expect(r.membership?.id).toBe("a");
    expect(r.nextMembership?.id).toBe("b");
    expect(r.coveredUntil).toBe("2027-01-29");
    expect(r.daysLeft).toBe(52);
    expect(r.ptSessionsLeft).toBe(9);
    expect(r.duePaise).toBe(1350000);
  });
});

describe("member status follows memberships", () => {
  const cur = sub({ startsOn: "2026-12-01", endsOn: "2026-12-30" });
  it("moves members, never leads", () => {
    expect(impliedStatus("lapsed", [cur], "2026-12-09")).toBe("active");
    expect(impliedStatus("active", [cur], "2027-01-02")).toBe("lapsed");
    expect(impliedStatus("at_risk", [cur], "2026-12-09")).toBe("at_risk");
    expect(impliedStatus("at_risk", [cur], "2026-12-09", true)).toBe("active");
    expect(impliedStatus("active", [{ ...cur, frozenFrom: D("2026-12-09"), frozenUntil: D("2026-12-15") }], "2026-12-10")).toBe("paused");
    expect(impliedStatus("paused", [cur], "2026-12-20")).toBe("active");
    expect(impliedStatus("trial", [], "2026-12-09")).toBe("trial");
    expect(impliedStatus("gone", [cur], "2027-02-01")).toBe("gone");
    expect(impliedStatus("active", [], "2026-12-09")).toBe("active"); // imported with no end date
  });
});

describe("freeze", () => {
  const s = sub({ startsOn: "2026-12-01", endsOn: "2026-12-30" });
  it("pushes the end date by the frozen days, within allowances", () => {
    expect(planFreeze(s, "2026-12-10", "2026-12-19", "2026-12-09", 15)).toEqual({ from: "2026-12-10", until: "2026-12-19", days: 10, newEnd: "2027-01-09" });
    expect(planFreeze(s, "2026-12-10", "2026-12-29", "2026-12-09", 15)).toMatch(/allows 15 freeze days; 15 left/);
    expect(planFreeze({ ...s, frozenDays: 15 }, "2026-12-10", "2026-12-11", "2026-12-09", 15)).toMatch(/all used/);
    expect(planFreeze(s, "2026-12-08", "2026-12-12", "2026-12-09", null)).toMatch(/past/);
    expect(planFreeze(s, "2026-12-12", "2026-12-10", "2026-12-09", null)).toMatch(/end before/);
    expect(planFreeze(s, "2027-01-05", "2027-01-10", "2026-12-09", null)).toMatch(/while the membership runs/);
    expect(planFreeze({ ...s, frozenFrom: D("2026-12-20"), frozenUntil: D("2026-12-22") }, "2026-12-10", "2026-12-11", "2026-12-09", null)).toMatch(/already frozen|booked/i);
  });
  it("unfreezing early gives the unused days back", () => {
    const f = { ...s, endsOn: D("2027-01-09"), frozenFrom: D("2026-12-10"), frozenUntil: D("2026-12-19"), frozenDays: 10 };
    expect(planUnfreeze(f, "2026-12-15")).toEqual({ returnedDays: 5, newEnd: "2027-01-04", until: "2026-12-14" });
    expect(planUnfreeze(f, "2026-12-09")).toEqual({ returnedDays: 10, newEnd: "2026-12-30", until: "2026-12-09" });
    expect(planUnfreeze(f, "2026-12-20")).toMatch(/already ended/);
  });
});

describe("collecting money", () => {
  it("builds a UPI link with the amount fixed", () => {
    const uri = upiUri({ upiId: "ironrepublic@okhdfcbank", payee: "Iron Republic", amountPaise: 450000, note: "Priya 3 months" });
    expect(uri).toBe("upi://pay?pa=ironrepublic%40okhdfcbank&pn=Iron%20Republic&am=4500.00&cu=INR&tn=Priya%203%20months");
  });
  it("offers the UPI QR only with a valid UPI ID and something to pay", () => {
    const acc = { upiId: "gym@okicici", upiName: null, provider: "none", providerAccount: null, providerStatus: null };
    expect(collectFor(acc, "Iron Republic", 100, "x").kind).toBe("upi_qr");
    expect(collectFor(acc, "Iron Republic", 0, "x").kind).toBe("none");
    expect(collectFor({ ...acc, upiId: "not a upi" }, "G", 100, "x").kind).toBe("none");
    expect(collectFor(null, "G", 100, "x").kind).toBe("none");
  });
  it("writes a receipt", () => {
    expect(receiptText({ name: "Priya Deshmukh", gymName: "Iron Republic", amountPaise: 300000, method: "upi", duePaise: 150000, until: "28 Feb" }))
      .toBe("Hi Priya, Iron Republic received ₹3,000 (UPI). Thank you!\nYour membership runs until 28 Feb.\nStill due: ₹1,500.");
  });
});
