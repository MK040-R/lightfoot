import { beforeAll, describe, expect, it } from "vitest";
import { forGym } from "@/lib/db/scoped";
import type { Actor } from "@/lib/access";
import { hasDb, makeGym, testPrisma } from "../support/db";
import {
  SalesError, cancelSubscription, confirmPayment, freezeMembership, markPtSession, memberReportsPayment, recordPayment,
  refreshMemberships, rejectPayment, savePackage, savePaymentAccount, savePlan, sell, unfreezeMembership, voidPayment,
} from "@/lib/memberships/service";
import { memberMoney, salesOverview } from "@/lib/memberships/queries";

describe.skipIf(!hasDb)("memberships and payments", () => {
  const prisma = hasDb ? testPrisma() : (undefined as never);
  let A: Awaited<ReturnType<typeof makeGym>>;
  let B: Awaited<ReturnType<typeof makeGym>>;
  const staff = (s: { id: string; userId: string; gymId: string; role: "owner" | "trainer"; name: string }) => ({
    actor: { kind: "staff", role: s.role, userId: s.userId, gymId: s.gymId, staffId: s.id, name: s.name } as Extract<Actor, { kind: "staff" }>,
    db: forGym(prisma, s.gymId),
  });
  const asMember = (m: { id: string; gymId: string; name: string }) => ({
    actor: { kind: "member", role: "member", userId: m.id, gymId: m.gymId, memberId: m.id, name: m.name } as Extract<Actor, { kind: "member" }>,
    db: forGym(prisma, m.gymId),
  });
  let n = 0;
  const phone = () => `+919${String(700000000 + n++ + Math.floor(Math.random() * 9e7)).padStart(9, "0")}`;
  const NOW = new Date("2026-12-09T06:00:00Z"); // 11:30 India time
  let plan3: { id: string };
  let pt12: { id: string };

  beforeAll(async () => {
    A = await makeGym(prisma, "sales-a");
    B = await makeGym(prisma, "sales-b");
    const owner = staff(A.owner);
    plan3 = await savePlan(owner, { name: "3 months", durationDays: 90, pricePaise: 450000, maxFreezeDays: 15 });
    pt12 = await savePackage(owner, { name: "12 sessions", sessions: 12, validDays: 45, pricePaise: 1200000 });
  });

  const lead = (status: "enquiry" | "trial" = "trial", trainerId: string | null = null) =>
    prisma.member.create({ data: { gymId: A.gym.id, name: "Priya Deshmukh", phone: phone(), status, trainerId } });

  it("only the owner sets plans; prices are checked", async () => {
    await expect(savePlan(staff(A.t1), { name: "1 month", durationDays: 30, pricePaise: 150000 })).rejects.toThrow(/Only the owner/);
    await expect(savePlan(staff(A.owner), { name: "x", durationDays: 30, pricePaise: 1 })).rejects.toThrow(/name/);
    await expect(savePlan(staff(A.owner), { name: "Bad", durationDays: NaN, pricePaise: 1 })).rejects.toThrow(/Length/);
  });

  it("join and pay: a trial becomes a member, with dues for the unpaid part", async () => {
    const m = await lead("trial");
    await prisma.followUp.create({ data: { gymId: A.gym.id, memberId: m.id, kind: "trial_end", dueAt: NOW } });
    const r = await sell(staff(A.owner), m.id, {
      planId: plan3.id, planPricePaise: 400000, packageId: pt12.id, ptTrainerId: A.t1.id,
      payment: { amountPaise: 1000000, method: "upi", reference: "412345678901" },
    }, NOW);
    expect(r).toMatchObject({ totalPaise: 1600000, paidPaise: 1000000, joined: true });
    const after = await prisma.member.findUniqueOrThrow({ where: { id: m.id } });
    expect(after).toMatchObject({ status: "active", track: "pt", trainerId: A.t1.id });
    expect(await prisma.followUp.count({ where: { memberId: m.id, doneAt: null } })).toBe(0);
    const money = await memberMoney(staff(A.owner), m.id, NOW);
    expect(money.summary.coveredUntil).toBe("2027-03-08");
    expect(money.summary.duePaise).toBe(600000); // membership paid in full first, PT partly
    expect(money.summary.ptSessionsLeft).toBe(12);
    expect(money.payments).toHaveLength(2); // one payment, split over membership and PT
    expect(money.history).toHaveLength(1);
    expect(money.history[0]).toMatchObject({ amountPaise: 1000000, parts: 2 });
    await voidPayment(staff(A.owner), money.payments[0]!.id, "Entered on the wrong member", NOW);
    expect((await memberMoney(staff(A.owner), m.id, NOW)).summary.duePaise).toBe(1600000); // both parts undone
    await recordPayment(staff(A.owner), m.id, { amountPaise: 1000000, method: "upi" }, NOW);

    await expect(recordPayment(staff(A.owner), m.id, { amountPaise: 700000, method: "cash" }, NOW)).rejects.toThrow(/more than they owe/);
    const rp = await recordPayment(staff(A.owner), m.id, { amountPaise: 600000, method: "cash" }, NOW);
    expect(rp.duePaise).toBe(0);
    await expect(recordPayment(staff(A.owner), m.id, { amountPaise: 100, method: "cash" }, NOW)).rejects.toThrow(/Nothing is owed/);
  });

  it("refuses bad sales", async () => {
    const m = await lead();
    const o = staff(A.owner);
    await expect(sell(o, m.id, {}, NOW)).rejects.toThrow(/Pick a membership plan/);
    await expect(sell(o, m.id, { packageId: pt12.id }, NOW)).rejects.toThrow(/trainer/);
    await expect(sell(o, m.id, { planId: plan3.id, payment: { amountPaise: 500000, method: "cash" } }, NOW)).rejects.toThrow(/more than the total/);
    await expect(sell(o, m.id, { planId: plan3.id, payment: { amountPaise: 100, method: "bitcoin" } }, NOW)).rejects.toThrow(/how they paid/);
    await sell(o, m.id, { planId: plan3.id, startsOn: "2026-12-09" }, NOW);
    await expect(sell(o, m.id, { planId: plan3.id, startsOn: "2026-12-20" }, NOW)).rejects.toThrow(/overlaps/);
  });

  it("renewal starts the day after the current membership and is not a new join", async () => {
    const m = await lead();
    const o = staff(A.owner);
    await sell(o, m.id, { planId: plan3.id, startsOn: "2026-12-01", payment: { amountPaise: 450000, method: "cash" } }, NOW);
    const r = await sell(o, m.id, { planId: plan3.id }, NOW);
    expect(r.joined).toBe(false);
    const subs = await prisma.subscription.findMany({ where: { memberId: m.id }, orderBy: { startsOn: "asc" } });
    expect(subs[1]!.startsOn.toISOString().slice(0, 10)).toBe("2027-03-01");
    expect(subs[1]!.renewalOf).toBe(subs[0]!.id);
    expect(await prisma.event.count({ where: { subjectId: m.id, type: "membership.renewed" } })).toBe(1);
  });

  it("trainers sell only to their own members; owner-only corrections", async () => {
    const mine = await lead("trial", A.t1.id);
    const theirs = await lead("trial", A.t2.id);
    await expect(sell(staff(A.t1), theirs.id, { planId: plan3.id }, NOW)).rejects.toThrow(/not assigned to you/);
    await sell(staff(A.t1), mine.id, { planId: plan3.id, payment: { amountPaise: 450000, method: "cash" } }, NOW);
    const pay = await prisma.payment.findFirstOrThrow({ where: { memberId: mine.id } });
    await expect(voidPayment(staff(A.t1), pay.id, "oops", NOW)).rejects.toThrow(/Only the owner/);
    await expect(voidPayment(staff(A.owner), pay.id, "", NOW)).rejects.toThrow(/Say why/);
    const sub = await prisma.subscription.findFirstOrThrow({ where: { memberId: mine.id } });
    await expect(cancelSubscription(staff(A.owner), sub.id, "mistake", NOW)).rejects.toThrow(/Undo them first/);
    await voidPayment(staff(A.owner), pay.id, "Entered twice", NOW);
    expect((await memberMoney(staff(A.owner), mine.id, NOW)).summary.duePaise).toBe(450000);
    await cancelSubscription(staff(A.owner), sub.id, "Sold by mistake", NOW);
    expect((await memberMoney(staff(A.owner), mine.id, NOW)).summary.duePaise).toBe(0);
  });

  it("member pays the gym's UPI QR, staff confirm or reject it", async () => {
    const m = await lead();
    await sell(staff(A.owner), m.id, { planId: plan3.id }, NOW);
    const me = asMember({ id: m.id, gymId: A.gym.id, name: m.name });
    await expect(memberReportsPayment(me, { amountPaise: 450000, reference: "12" }, NOW)).rejects.toThrow(/reference/);
    await expect(memberReportsPayment(me, { amountPaise: 999999, reference: "412345678901" }, NOW)).rejects.toThrow(/more than you owe/);
    await memberReportsPayment(me, { amountPaise: 200000, reference: "412345678901" }, NOW);
    await expect(memberReportsPayment(me, { amountPaise: 100, reference: "412345678901" }, NOW)).rejects.toThrow(/already sent/);
    await expect(memberReportsPayment(me, { amountPaise: 300000, reference: "412345678902" }, NOW)).rejects.toThrow(/more than you owe/); // 2,500 still open
    await memberReportsPayment(me, { amountPaise: 250000, reference: "412345678902" }, NOW);
    const pending = await prisma.payment.findMany({ where: { memberId: m.id, status: "pending" }, orderBy: { amountPaise: "asc" } });
    expect(pending).toHaveLength(2);
    expect((await memberMoney(me, m.id, NOW)).summary.duePaise).toBe(450000); // pending doesn't count yet
    expect((await salesOverview(staff(A.owner), NOW)).pending.map((p) => p.id)).toEqual(expect.arrayContaining(pending.map((p) => p.id)));
    await confirmPayment(staff(A.owner), pending[1]!.id, NOW);
    await rejectPayment(staff(A.owner), pending[0]!.id, "Not in account", NOW);
    expect((await memberMoney(me, m.id, NOW)).summary.duePaise).toBe(200000);
    await expect(confirmPayment(staff(A.owner), pending[0]!.id, NOW)).rejects.toThrow(/waiting for a check/);
  });

  it("freeze moves the end date and any renewal; unfreeze gives unused days back", async () => {
    const m = await lead();
    const o = staff(A.owner);
    await sell(o, m.id, { planId: plan3.id, startsOn: "2026-12-01" }, NOW); // ends 2027-02-28
    await sell(o, m.id, { planId: plan3.id }, NOW); // 2027-03-01 to 2027-05-29
    const [cur] = await prisma.subscription.findMany({ where: { memberId: m.id }, orderBy: { startsOn: "asc" } });
    await expect(freezeMembership(staff(A.t1), cur!.id, "2026-12-09", "2026-12-18", null, NOW)).rejects.toThrow(/Only the owner/);
    await expect(freezeMembership(o, cur!.id, "2026-12-09", "2026-12-28", null, NOW)).rejects.toThrow(/allows 15/);
    await freezeMembership(o, cur!.id, "2026-12-09", "2026-12-18", "Travel", NOW);
    let subs = await prisma.subscription.findMany({ where: { memberId: m.id }, orderBy: { startsOn: "asc" } });
    const day = (d: Date) => d.toISOString().slice(0, 10);
    expect(subs.map((s) => [day(s.startsOn), day(s.endsOn)])).toEqual([["2026-12-01", "2027-03-10"], ["2027-03-11", "2027-06-08"]]);
    expect((await prisma.member.findUniqueOrThrow({ where: { id: m.id } })).status).toBe("paused");

    await unfreezeMembership(o, cur!.id, new Date("2026-12-13T06:00:00Z")); // 4 days used, 6 back
    subs = await prisma.subscription.findMany({ where: { memberId: m.id }, orderBy: { startsOn: "asc" } });
    expect(subs.map((s) => [day(s.startsOn), day(s.endsOn)])).toEqual([["2026-12-01", "2027-03-04"], ["2027-03-05", "2027-06-02"]]);
    expect(subs[0]!.frozenDays).toBe(4);
    expect((await prisma.member.findUniqueOrThrow({ where: { id: m.id } })).status).toBe("active");
  });

  it("PT sessions: mark done and undo, never past the total", async () => {
    const m = await lead("trial", A.t1.id);
    await sell(staff(A.owner), m.id, { packageId: pt12.id }, NOW);
    const s = await prisma.subscription.findFirstOrThrow({ where: { memberId: m.id } });
    expect(s.trainerId).toBe(A.t1.id);
    await expect(markPtSession(staff(A.t2), s.id, 1, NOW)).rejects.toThrow(/not found/);
    expect(await markPtSession(staff(A.t1), s.id, 1, NOW)).toEqual({ used: 1, total: 12 });
    await markPtSession(staff(A.t1), s.id, -1, NOW);
    await expect(markPtSession(staff(A.t1), s.id, -1, NOW)).rejects.toThrow(/No sessions/);
    await prisma.subscription.update({ where: { id: s.id }, data: { sessionsUsed: 12 } });
    await expect(markPtSession(staff(A.t1), s.id, 1, NOW)).rejects.toThrow(/All sessions/);
  });

  it("nightly refresh ends memberships and lapses members; safe to run twice", async () => {
    const m = await lead();
    await sell(staff(A.owner), m.id, { planId: plan3.id, startsOn: "2026-12-01" }, NOW);
    const r1 = await refreshMemberships(forGym(prisma, A.gym.id), A.gym.id, "2027-03-01");
    expect(r1.statusChanges.find((c) => c.memberId === m.id)).toMatchObject({ from: "active", to: "lapsed" });
    const r2 = await refreshMemberships(forGym(prisma, A.gym.id), A.gym.id, "2027-03-01");
    expect(r2.statusChanges.find((c) => c.memberId === m.id)).toBeUndefined();
    expect((await prisma.subscription.findFirstOrThrow({ where: { memberId: m.id } })).status).toBe("ended");
    // Renewing brings them back.
    await sell(staff(A.owner), m.id, { planId: plan3.id }, new Date("2027-03-01T06:00:00Z"));
    expect((await prisma.member.findUniqueOrThrow({ where: { id: m.id } })).status).toBe("active");
  });

  it("another gym can't sell or read this gym's plans, members or payments", async () => {
    const m = await lead();
    const other = staff(B.owner);
    await expect(sell(other, m.id, { planId: plan3.id }, NOW)).rejects.toThrow(SalesError);
    const bm = await prisma.member.create({ data: { gymId: B.gym.id, name: "B member", phone: phone(), status: "trial" } });
    await expect(sell(other, bm.id, { planId: plan3.id }, NOW)).rejects.toThrow(/isn't on sale/);
    expect((await salesOverview(other, NOW)).dues).toEqual([]);
    await savePaymentAccount(other, { upiId: "gymb@okaxis", upiName: "Gym B" });
    expect(await forGym(prisma, A.gym.id).paymentAccount.findFirst()).toBeNull();
    await expect(savePaymentAccount(staff(A.owner), { upiId: "not-a-upi" })).rejects.toThrow(/UPI ID/);
  });
});
