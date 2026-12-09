import { beforeAll, describe, expect, it } from "vitest";
import { forGym } from "@/lib/db/scoped";
import type { Actor } from "@/lib/access";
import { hasDb, makeGym, testPrisma } from "../support/db";
import { AttendanceError, findForCheckIn, markVisit, memberAttendance, removeVisit, selfCheckIn, todaysVisits } from "@/lib/attendance/service";
import { ProfileError, addNote, deleteNote, listNotes, saveIdentity } from "@/lib/profile/service";
import { profileSections } from "@/lib/profile/queries";

describe.skipIf(!hasDb)("attendance and member profile", () => {
  const prisma = hasDb ? testPrisma() : (undefined as never);
  let A: Awaited<ReturnType<typeof makeGym>>;
  let B: Awaited<ReturnType<typeof makeGym>>;
  const staff = (s: { id: string; userId: string; gymId: string; role: "owner" | "trainer"; name: string }) => ({
    actor: { kind: "staff", role: s.role, userId: s.userId, gymId: s.gymId, staffId: s.id, name: s.name } as Extract<Actor, { kind: "staff" }>,
    db: forGym(prisma, s.gymId),
  });
  const member = (m: { id: string; gymId: string; name: string }, userId: string) => ({
    actor: { kind: "member", role: "member", userId, gymId: m.gymId, memberId: m.id, name: m.name } as Extract<Actor, { kind: "member" }>,
    db: forGym(prisma, m.gymId),
  });
  const pin = { latitude: 18.5204, longitude: 73.8567 };
  const near = { ...pin, accuracy: 20 };
  const far = { latitude: 18.53, longitude: 73.8567, accuracy: 20 }; // ~1 km

  beforeAll(async () => {
    A = await makeGym(prisma, "att-a");
    B = await makeGym(prisma, "att-b");
    await prisma.gym.update({ where: { id: A.gym.id }, data: pin });
  });

  it("member checks in once a day near the gym, earns 1 point; a second try the same day changes nothing", async () => {
    const me = member(A.m1, A.users.t1.id); // userId only labels the actor here
    const t = new Date("2026-12-09T03:00:00Z"); // 08:30 India
    expect(await selfCheckIn(me, near, t)).toMatchObject({ status: "checked_in", day: "2026-12-09", points: 1 });
    expect(await selfCheckIn(me, near, new Date("2026-12-09T12:00:00Z"))).toMatchObject({ status: "already", points: 0 });
    // 23:00 UTC on the 9th is the 10th in India: a new day
    expect(await selfCheckIn(me, near, new Date("2026-12-09T23:00:00Z"))).toMatchObject({ status: "checked_in", day: "2026-12-10" });
    expect(await prisma.visit.count({ where: { memberId: A.m1.id } })).toBe(2);
    const pts = await prisma.pointsEntry.aggregate({ where: { memberId: A.m1.id }, _sum: { points: true } });
    expect(pts._sum.points).toBe(2);
    const v = await prisma.visit.findFirstOrThrow({ where: { memberId: A.m1.id }, orderBy: { at: "asc" } });
    expect(v).toMatchObject({ method: "app", gymId: A.gym.id, accuracyM: 20 });
    expect(v.distanceM).toBeLessThan(5);
  });

  it("refuses check-in when far, when the gym has no pin, or when the membership has ended", async () => {
    const me = member(A.m2, A.users.t2.id);
    await expect(selfCheckIn(me, far)).rejects.toThrow(/don't seem to be at the gym/);
    expect(await prisma.event.count({ where: { subjectId: A.m2.id, type: "visit.refused" } })).toBe(1);
    await expect(selfCheckIn(member(B.m1, B.users.t1.id), near)).rejects.toThrow(/hasn't set its location/);
    await prisma.member.update({ where: { id: A.m2.id }, data: { status: "lapsed" } });
    await expect(selfCheckIn(me, near)).rejects.toThrow(AttendanceError);
    await expect(markVisit(staff(A.owner), A.m2.id)).rejects.toThrow(/ended/);
    await prisma.member.update({ where: { id: A.m2.id }, data: { status: "active" } });
  });

  it("trainers mark only their own members; the owner marks anyone; undo takes the point back", async () => {
    const t = new Date("2026-12-11T05:00:00Z");
    await expect(markVisit(staff(A.t1), A.m2.id, t)).rejects.toThrow(/not assigned/);
    await expect(markVisit(staff(B.owner), A.m2.id, t)).rejects.toThrow(/not found/i);
    const r = await markVisit(staff(A.t2), A.m2.id, t);
    expect(r.status).toBe("checked_in");
    const v = await prisma.visit.findFirstOrThrow({ where: { memberId: A.m2.id, day: new Date("2026-12-11") } });
    expect(v).toMatchObject({ method: "trainer", recordedBy: A.users.t2.id });

    expect((await todaysVisits(staff(A.t1), t)).map((x) => x.member.id)).not.toContain(A.m2.id);
    expect((await todaysVisits(staff(A.owner), t)).map((x) => x.member.id)).toContain(A.m2.id);
    expect((await findForCheckIn(staff(A.t1), "Member", t)).map((m) => m.id)).toEqual([A.m1.id]);

    await expect(removeVisit(staff(A.t2), v.id, new Date("2026-12-12T05:00:00Z"))).rejects.toThrow(/Only today/);
    await removeVisit(staff(A.t2), v.id, t);
    expect(await prisma.visit.count({ where: { id: v.id } })).toBe(0);
    expect(await prisma.pointsEntry.count({ where: { memberId: A.m2.id, reason: "check_in:2026-12-11" } })).toBe(0);
  });

  it("attendance numbers for the profile; hidden from other trainers and members", async () => {
    const a = await memberAttendance(staff(A.t1), A.m1.id, new Date("2026-12-10T10:00:00Z"));
    expect(a).toMatchObject({ points: 2, today: "2026-12-10" });
    expect(a!.stats).toMatchObject({ lastVisit: "2026-12-10", thisWeek: 2, weekStreak: 1 });
    expect(await memberAttendance(staff(A.t2), A.m1.id)).toBeNull();
    expect(await memberAttendance(member(A.m2, A.users.t2.id), A.m1.id)).toBeNull();
  });

  it("identity: staff and the member themselves can edit; JSON emergency stored and cleared", async () => {
    const r = await saveIdentity(staff(A.t1), A.m1.id, { dateOfBirth: "1992-03-04", gender: "female", emergencyName: "Meena", emergencyPhone: "9822041187", emergencyRelation: "Parent" });
    expect(r).toMatchObject({ ok: true, changed: ["date of birth", "gender", "emergency contact"] });
    let m = await prisma.member.findUniqueOrThrow({ where: { id: A.m1.id } });
    expect(m.emergency).toEqual({ name: "Meena", phone: "+919822041187", relation: "Parent" });
    expect(await saveIdentity(staff(A.t1), A.m1.id, { dateOfBirth: "1992-03-04", gender: "female", emergencyName: "Meena", emergencyPhone: "+91 98220 41187", emergencyRelation: "Parent" }))
      .toMatchObject({ ok: true, changed: [] });
    expect(await saveIdentity(member(A.m1, A.users.t1.id), A.m1.id, { emergencyName: "" })).toMatchObject({ ok: true });
    m = await prisma.member.findUniqueOrThrow({ where: { id: A.m1.id } });
    expect(m).toMatchObject({ emergency: null, gender: null, dateOfBirth: null });
    expect(await saveIdentity(staff(A.t1), A.m1.id, { gender: "robot" })).toMatchObject({ ok: false });
    await expect(saveIdentity(staff(A.t2), A.m1.id, {})).rejects.toThrow(ProfileError);
    await expect(saveIdentity(member(A.m2, A.users.t2.id), A.m1.id, {})).rejects.toThrow(ProfileError);
  });

  it("notes: staff only, scoped; author or owner deletes", async () => {
    const n = await addNote(staff(A.t1), A.m1.id, "  Knee better  ");
    expect(n.body).toBe("Knee better");
    await expect(addNote(staff(A.t2), A.m1.id, "x")).rejects.toThrow(/not assigned/);
    await expect(addNote(staff(A.t1), A.m1.id, "   ")).rejects.toThrow(/Write the note/);
    const list = await listNotes(staff(A.owner), A.m1.id);
    expect(list[0]).toMatchObject({ body: "Knee better", authorName: "Trainer One" });
    expect(await listNotes(staff(B.owner), A.m1.id)).toEqual([]);
    const n2 = await addNote(staff(A.owner), A.m1.id, "Owner note");
    await expect(deleteNote(staff(A.t1), n2.id)).rejects.toThrow(/Only the person/);
    await deleteNote(staff(A.owner), n.id);
    expect(await prisma.memberNote.count({ where: { memberId: A.m1.id } })).toBe(1);
  });

  it("profile sections: re-test due 28 days after the last completed test; null for someone else's member", async () => {
    await prisma.testSession.create({ data: { gymId: A.gym.id, memberId: A.m1.id, kind: "baseline", status: "completed", completedAt: new Date("2026-12-01T06:00:00Z") } });
    const s = await profileSections(staff(A.owner), A.m1.id, new Date("2026-12-10T06:00:00Z"));
    expect(s!.movement).toEqual({ lastTestDay: "2026-12-01", retestDue: "2026-12-29" });
    expect(s!.identity.photoUrl).toBeNull();
    expect(await profileSections(staff(A.t2), A.m1.id)).toBeNull();
  });
});
