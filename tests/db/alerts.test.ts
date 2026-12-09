import { beforeAll, describe, expect, it } from "vitest";
import { forGym } from "@/lib/db/scoped";
import type { Actor } from "@/lib/access";
import { hasDb, makeGym, testPrisma } from "../support/db";
import { syncGymAlerts } from "@/lib/alerts/sync";
import { AlertActionError, alertCounts, dismissAlert, listAlerts, markAlertDone, oneTapWhatsApp, reopenAlert, saveTemplate, sendLog, snoozeAlert } from "@/lib/alerts/service";
import { dashboardData } from "@/lib/dashboard/queries";

const NOW = new Date("2026-12-20T06:00:00Z");
const day = (s: string) => new Date(s + "T00:00:00Z");
const at = (s: string) => new Date(Date.parse(s + "T00:00:00Z") + 4.5 * 3600_000); // 10:00 India

describe.skipIf(!hasDb)("alerts engine and inbox", () => {
  const prisma = hasDb ? testPrisma() : (undefined as never);
  let A: Awaited<ReturnType<typeof makeGym>>;
  let B: Awaited<ReturnType<typeof makeGym>>;
  const staff = (s: { id: string; userId: string; gymId: string; role: "owner" | "trainer"; name: string }) => ({
    actor: { kind: "staff", role: s.role, userId: s.userId, gymId: s.gymId, staffId: s.id, name: s.name } as Extract<Actor, { kind: "staff" }>,
    db: forGym(prisma, s.gymId),
  });
  const sync = (g: { gym: { id: string } }, now = NOW) => syncGymAlerts(forGym(prisma, g.gym.id), g.gym.id, now);

  beforeAll(async () => {
    A = await makeGym(prisma, "alerts-a");
    B = await makeGym(prisma, "alerts-b");
    const plan = await prisma.membershipPlan.create({ data: { gymId: A.gym.id, name: "Monthly", durationDays: 30, pricePaise: 150000 } });
    // m1 (trainer 1): visits stopped on 10 Dec, membership ends 24 Dec, paid ₹500 of ₹1,500.
    await prisma.member.update({ where: { id: A.m1.id }, data: { createdAt: at("2026-11-01") } });
    await prisma.member.update({ where: { id: A.m2.id }, data: { createdAt: at("2026-11-01") } });
    await prisma.visit.createMany({ data: [
      { gymId: A.gym.id, memberId: A.m1.id, at: at("2026-11-20"), day: day("2026-11-20"), method: "app" },
      { gymId: A.gym.id, memberId: A.m1.id, at: at("2026-12-10"), day: day("2026-12-10"), method: "app" },
      { gymId: A.gym.id, memberId: A.m2.id, at: at("2026-12-19"), day: day("2026-12-19"), method: "app" },
    ] });
    const s = await prisma.subscription.create({ data: { gymId: A.gym.id, memberId: A.m1.id, planId: plan.id, startsOn: day("2026-11-25"), endsOn: day("2026-12-24"), pricePaise: plan.pricePaise } });
    await prisma.payment.create({ data: { gymId: A.gym.id, memberId: A.m1.id, subscriptionId: s.id, amountPaise: 50000, method: "cash", paidAt: at("2026-11-25") } });
    // Gym B: a member who would alert, to prove gyms stay apart.
    await prisma.visit.create({ data: { gymId: B.gym.id, memberId: B.m1.id, at: at("2026-11-01"), day: day("2026-11-01"), method: "app" } });
  });

  it("raises alerts, flags at risk, and moves the member to at_risk", async () => {
    const r = await sync(A);
    expect(r).toMatchObject({ raised: 3, cleared: 0, nowAtRisk: 1 });
    const alerts = await prisma.alert.findMany({ where: { gymId: A.gym.id }, orderBy: { kind: "asc" } });
    expect(alerts.map((a) => [a.kind, a.memberId])).toEqual([["at_risk_no_visit", A.m1.id], ["dues", A.m1.id], ["renewal_due", A.m1.id]]);
    expect((await prisma.member.findUniqueOrThrow({ where: { id: A.m1.id } })).status).toBe("at_risk");
    expect(await prisma.riskFlag.count({ where: { memberId: A.m1.id, clearedOn: null } })).toBe(2);
    expect(await prisma.event.count({ where: { gymId: A.gym.id, type: "member.at_risk", subjectId: A.m1.id } })).toBe(1);
  });

  it("running twice changes nothing", async () => {
    expect(await sync(A)).toMatchObject({ raised: 0, refreshed: 0, cleared: 0, flagsRaised: 0, nowAtRisk: 0 });
    expect(await prisma.alert.count({ where: { gymId: A.gym.id } })).toBe(3);
  });

  it("trainers see only their members' alerts; the owner sees all; other gyms see none", async () => {
    expect((await listAlerts(staff(A.t1), {}, NOW)).length).toBe(3);
    expect((await listAlerts(staff(A.t2), {}, NOW)).length).toBe(0);
    expect((await alertCounts(staff(A.owner), undefined, NOW))).toMatchObject({ all: 3, dues: 1, renewals: 1, risk: 1 });
    const [first] = await listAlerts(staff(A.owner), {}, NOW);
    expect(first.kind).toBe("dues"); // money first
    await expect(markAlertDone(staff(A.t2), first.id, NOW)).rejects.toThrow(AlertActionError);
    await expect(markAlertDone(staff(B.owner), first.id, NOW)).rejects.toThrow(AlertActionError);
  });

  it("one-tap WhatsApp logs who sent what, and returns a wa.me link", async () => {
    const dues = (await listAlerts(staff(A.t1), { tab: "dues" }, NOW))[0];
    const url = await oneTapWhatsApp(staff(A.t1), dues.id, "Iron Republic", NOW);
    expect(url).toMatch(/^https:\/\/wa\.me\/919\d{9}\?text=/);
    expect(decodeURIComponent(url.split("text=")[1])).toContain("₹1,000 is pending for your Monthly");
    const msg = await prisma.message.findFirstOrThrow({ where: { alertId: dues.id } });
    expect(msg).toMatchObject({ status: "one_tap", sentBy: A.t1.userId, memberId: A.m1.id, templateKey: "alert.dues", direction: "outbound" });
    expect((await prisma.alert.findUniqueOrThrow({ where: { id: dues.id } })).contactedAt).not.toBeNull();
    expect((await sendLog(staff(A.owner))).map((m) => m.senderName)).toEqual(["Trainer One"]);
    expect(await sendLog(staff(A.t2))).toEqual([]);
  });

  it("the owner's template replaces the default; empty resets it", async () => {
    await expect(saveTemplate(staff(A.t1), "dues", "x")).rejects.toThrow(AlertActionError);
    await saveTemplate(staff(A.owner), "dues", "{name}, please clear {amount}.");
    const dues = (await listAlerts(staff(A.owner), { tab: "dues" }, NOW))[0];
    expect(decodeURIComponent((await oneTapWhatsApp(staff(A.owner), dues.id, "G", NOW)).split("text=")[1])).toMatch(/^Member, please clear ₹1,000\.$/);
    await saveTemplate(staff(A.owner), "dues", "  ");
    expect(await prisma.messageTemplate.count({ where: { gymId: A.gym.id } })).toBe(0);
  });

  it("snooze hides an alert until it wakes; done and dismiss close it, reopen brings it back", async () => {
    const owner = staff(A.owner);
    const [risk] = await listAlerts(owner, { tab: "risk" }, NOW);
    await expect(snoozeAlert(owner, risk.id, 2, NOW)).rejects.toThrow(AlertActionError);
    await snoozeAlert(owner, risk.id, 3, NOW);
    expect(await listAlerts(owner, { tab: "risk" }, NOW)).toEqual([]);
    expect((await listAlerts(owner, { tab: "risk", view: "snoozed" }, NOW)).length).toBe(1);
    expect((await listAlerts(owner, { tab: "risk" }, new Date(NOW.getTime() + 4 * 86_400_000))).length).toBe(1);

    const [renewal] = await listAlerts(owner, { tab: "renewals" }, NOW);
    await markAlertDone(owner, renewal.id, NOW);
    await sync(A, new Date(NOW.getTime() + 3600_000)); // done alerts stay done while the condition lasts
    expect((await prisma.alert.findUniqueOrThrow({ where: { id: renewal.id } })).status).toBe("done");
    await reopenAlert(owner, renewal.id);
    await dismissAlert(owner, renewal.id, NOW);
    expect((await listAlerts(owner, { view: "closed" }, NOW)).map((a) => a.id)).toContain(renewal.id);
  });

  it("alerts clear themselves when the reason goes away, and the member goes back to active", async () => {
    const s = await prisma.subscription.findFirstOrThrow({ where: { memberId: A.m1.id } });
    await prisma.payment.create({ data: { gymId: A.gym.id, memberId: A.m1.id, subscriptionId: s.id, amountPaise: 100000, method: "upi", paidAt: NOW } });
    await prisma.subscription.create({ data: { gymId: A.gym.id, memberId: A.m1.id, planId: s.planId, startsOn: day("2026-12-25"), endsOn: day("2027-01-24"), pricePaise: 150000 } });
    await prisma.visit.create({ data: { gymId: A.gym.id, memberId: A.m1.id, at: NOW, day: day("2026-12-20"), method: "app" } });
    const later = new Date(NOW.getTime() + 2 * 3600_000);
    const r = await sync(A, later);
    expect(r).toMatchObject({ cleared: 2, backToActive: 1, flagsCleared: 2 }); // dues and not-visiting; renewal was dismissed
    // New subscription isn't paid: a fresh dues alert appears only once it starts.
    expect(await prisma.alert.count({ where: { gymId: A.gym.id, status: { in: ["open", "snoozed"] } } })).toBe(0);
    expect((await prisma.member.findUniqueOrThrow({ where: { id: A.m1.id } })).status).toBe("active");
  });

  it("follow-up alerts: done in the inbox ticks the follow-up", async () => {
    const f = await prisma.followUp.create({ data: { gymId: A.gym.id, memberId: A.m2.id, kind: "custom", dueAt: at("2026-12-20"), note: "Call about PT" } });
    await sync(A, new Date(NOW.getTime() + 3 * 3600_000));
    const [a] = await listAlerts(staff(A.t2), { tab: "followups" }, NOW);
    expect(a.data).toMatchObject({ followUpId: f.id, note: "Call about PT" });
    await markAlertDone(staff(A.t2), a.id, NOW);
    expect((await prisma.followUp.findUniqueOrThrow({ where: { id: f.id } })).doneAt).not.toBeNull();
  });

  it("gym B's sync touches only gym B", async () => {
    const before = await prisma.alert.count({ where: { gymId: A.gym.id } });
    await sync(B);
    expect(await prisma.alert.count({ where: { gymId: A.gym.id } })).toBe(before);
    expect(await prisma.alert.count({ where: { gymId: B.gym.id, kind: "at_risk_no_visit" } })).toBe(2);
  });

  it("dashboard numbers come from the same data", async () => {
    const d = await dashboardData(staff(A.owner), 30, NOW);
    expect(d.paying).toBe(2);
    expect(d.visits.now).toBe(3); // 20 Nov falls outside the 30 days
    expect(d.uniqueVisitors).toBe(2);
    expect(d.attendance).toHaveLength(30);
    expect(d.attendance.at(-1)).toEqual({ day: "2026-12-20", n: 1 });
    expect(d.trainerLoad.map((t) => [t.name, t.members])).toEqual([["Trainer One", 1], ["Trainer Two", 1]]);
  });
});
