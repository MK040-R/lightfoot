import { beforeAll, describe, expect, it } from "vitest";
import { forGym } from "@/lib/db/scoped";
import type { Actor } from "@/lib/access";
import { hasDb, makeGym, testPrisma } from "../support/db";
import { savePackage, sell } from "@/lib/memberships/service";
import { needsBooking, ptRoster, runningLow, sessionsBetween } from "@/lib/pt/queries";
import { bookSessions, cancelSeries, cancelSession, markSession, memberBook, memberCancel, memberFreeSlots, saveTrainerHours } from "@/lib/pt/service";
import { DEFAULT_HOURS } from "@/lib/gym-setup/hours";

describe.skipIf(!hasDb)("PT sessions", () => {
  const prisma = hasDb ? testPrisma() : (undefined as never);
  let A: Awaited<ReturnType<typeof makeGym>>;
  const staff = (s: { id: string; userId: string; gymId: string; role: "owner" | "trainer"; name: string }) => ({
    actor: { kind: "staff", role: s.role, userId: s.userId, gymId: s.gymId, staffId: s.id, name: s.name } as Extract<Actor, { kind: "staff" }>,
    db: forGym(prisma, s.gymId),
  });
  const asMember = (m: { id: string; gymId: string; name: string }) => ({
    actor: { kind: "member", role: "member", userId: m.id, gymId: m.gymId, memberId: m.id, name: m.name } as Extract<Actor, { kind: "member" }>,
    db: forGym(prisma, m.gymId),
  });
  const NOW = new Date("2026-12-09T00:30:00Z"); // Wed 6:00 am India time
  let pkg6: { id: string };
  let n = 0;
  const phone = () => `+918${String(600000000 + n++ + Math.floor(Math.random() * 9e7)).padStart(9, "0")}`;

  async function ptMember(trainer: { id: string }, sessions = pkg6) {
    const m = await prisma.member.create({ data: { gymId: A.gym.id, name: `PT Member ${n}`, phone: phone(), status: "trial", trainerId: trainer.id } });
    await sell(staff(A.owner), m.id, { packageId: sessions.id, ptTrainerId: trainer.id }, NOW);
    return m;
  }

  beforeAll(async () => {
    A = await makeGym(prisma, "pt");
    await prisma.gym.update({ where: { id: A.gym.id }, data: { hours: DEFAULT_HOURS } });
    pkg6 = await savePackage(staff(A.owner), { name: "6 sessions", sessions: 6, validDays: 30, pricePaise: 600000 });
  });

  it("repeat weekly books until the package runs out and skips clashes", async () => {
    const m = await ptMember(A.t1);
    const other = await ptMember(A.t1);
    await bookSessions(staff(A.t1), { memberId: other.id, day: "2026-12-11", time: "07:00" }, NOW); // Fri 7 am taken
    const r = await bookSessions(staff(A.t1), { memberId: m.id, day: "2026-12-09", time: "07:00", repeat: { weekdays: ["mon", "wed", "fri"], weeks: 4 } }, NOW);
    expect(r.booked).toEqual(["2026-12-09", "2026-12-14", "2026-12-16", "2026-12-18", "2026-12-21", "2026-12-23"]);
    expect(r.skipped[0]).toEqual({ day: "2026-12-11", why: "Trainer is busy" });
    expect(r.skipped.at(-1)?.why).toBe("no sessions left on the package");
    const full = await bookSessions(staff(A.t1), { memberId: m.id, day: "2026-12-26", time: "07:00" }, NOW);
    expect(full).toEqual({ booked: [], skipped: [{ day: "2026-12-26", why: "no sessions left on the package" }] });
  });

  it("only the member's trainer (or the owner) can book; trainers see only their own sessions", async () => {
    const m = await ptMember(A.t1);
    await expect(bookSessions(staff(A.t2), { memberId: m.id, day: "2026-12-10", time: "09:00" }, NOW)).rejects.toThrow(/not found|another trainer/i);
    await bookSessions(staff(A.owner), { memberId: m.id, day: "2026-12-10", time: "09:00" }, NOW);
    const t2 = await sessionsBetween(staff(A.t2), "2026-12-07", "2026-12-14");
    expect(t2.some((s) => s.member.id === m.id)).toBe(false);
    const t1 = await sessionsBetween(staff(A.t1), "2026-12-07", "2026-12-14");
    expect(t1.some((s) => s.member.id === m.id)).toBe(true);
  });

  it("done and no-show use a session, undo gives it back, cancel uses none", async () => {
    const m = await ptMember(A.t1);
    const r = await bookSessions(staff(A.t1), { memberId: m.id, day: "2026-12-09", time: "10:00", repeat: { weekdays: ["wed"], weeks: 2 } }, NOW);
    expect(r.booked).toHaveLength(2);
    const [first, second] = await prisma.booking.findMany({ where: { memberId: m.id }, include: { slot: true }, orderBy: { slot: { startsAt: "asc" } } });
    const used = async () => (await prisma.subscription.findFirstOrThrow({ where: { memberId: m.id, packageId: pkg6.id } })).sessionsUsed;
    await expect(markSession(staff(A.t1), first!.id, "attended", NOW)).rejects.toThrow(/Mark it once it begins/);
    const atTen = new Date("2026-12-09T04:35:00Z");
    await markSession(staff(A.t1), first!.id, "attended", atTen);
    expect(await used()).toBe(1);
    await markSession(staff(A.t1), first!.id, "no_show", atTen);
    expect(await used()).toBe(1);
    await markSession(staff(A.t1), first!.id, "booked", atTen);
    expect(await used()).toBe(0);
    await cancelSession(staff(A.t1), second!.id, "travelling", NOW);
    expect(await used()).toBe(0);
    await expect(markSession(staff(A.t1), second!.id, "attended", new Date("2026-12-17T00:00:00Z"))).rejects.toThrow(/cancelled/);
  });

  it("cancel series cancels this and later repeats only", async () => {
    const m = await ptMember(A.t2);
    await bookSessions(staff(A.t2), { memberId: m.id, day: "2026-12-10", time: "18:00", repeat: { weekdays: ["thu"], weeks: 3 } }, NOW);
    const rows = await prisma.booking.findMany({ where: { memberId: m.id }, include: { slot: true }, orderBy: { slot: { startsAt: "asc" } } });
    expect(await cancelSeries(staff(A.t2), rows[1]!.id, NOW)).toBe(2);
    const after = await prisma.booking.findMany({ where: { memberId: m.id }, include: { slot: true }, orderBy: { slot: { startsAt: "asc" } } });
    expect(after.map((b) => b.status)).toEqual(["booked", "cancelled", "cancelled"]);
  });

  it("members book free slots inside the trainer's hours and cancel with notice", async () => {
    const m = await ptMember(A.t2);
    await saveTrainerHours(staff(A.t2), A.t2.id, { hours: { ...DEFAULT_HOURS, fri: [["06:00", "08:00"]] }, sessionMins: 60 });
    await expect(saveTrainerHours(staff(A.t1), A.t2.id, { hours: DEFAULT_HOURS, sessionMins: 60 })).rejects.toThrow(/own hours/);
    const me = asMember({ id: m.id, gymId: A.gym.id, name: m.name });
    const { starts } = await memberFreeSlots(me, "2026-12-11", NOW);
    expect(starts.map((s) => s.toISOString())).toEqual(["2026-12-11T00:30:00.000Z", "2026-12-11T01:00:00.000Z", "2026-12-11T01:30:00.000Z"]);
    await memberBook(me, starts[0]!, NOW);
    const again = await memberFreeSlots(me, "2026-12-11", NOW);
    expect(again.starts.map((s) => s.toISOString())).toEqual(["2026-12-11T01:30:00.000Z"]);
    await expect(memberBook(me, new Date("2026-12-11T05:00:00Z"), NOW)).rejects.toThrow(/just taken/);
    const b = await prisma.booking.findFirstOrThrow({ where: { memberId: m.id } });
    await expect(memberCancel(me, b.id, new Date("2026-12-11T00:00:00Z"))).rejects.toThrow(/Message your trainer/);
    await memberCancel(me, b.id, NOW);
    expect((await prisma.booking.findUniqueOrThrow({ where: { id: b.id } })).status).toBe("cancelled");
  });

  it("roster lists who needs booking and who's running low", async () => {
    const m = await ptMember(A.t1);
    const roster = await ptRoster(staff(A.t1), NOW);
    const row = roster.find((r) => r.memberId === m.id)!;
    expect(row).toMatchObject({ total: 6, used: 0, booked: 0 });
    expect(needsBooking(roster, NOW).some((r) => r.memberId === m.id)).toBe(true);
    expect(runningLow([{ ...row, used: 4 }], "2026-12-09")).toHaveLength(1);
    expect((await ptRoster(staff(A.t2), NOW)).some((r) => r.memberId === m.id)).toBe(false);
  });
});
