import { beforeAll, describe, expect, it } from "vitest";
import { forGym, TenancyError } from "@/lib/db/scoped";
import { listMembers, getMember } from "@/lib/data/members";
import type { Actor } from "@/lib/access";
import { hasDb, makeGym, testPrisma } from "../support/db";

describe.skipIf(!hasDb)("gym fence: one gym can never reach another gym's rows", () => {
  const prisma = hasDb ? testPrisma() : (undefined as never);
  let A: Awaited<ReturnType<typeof makeGym>>;
  let B: Awaited<ReturnType<typeof makeGym>>;

  beforeAll(async () => {
    A = await makeGym(prisma, "a");
    B = await makeGym(prisma, "b");
  });

  it("reads: findMany, findFirst, findUnique, count, aggregate, groupBy only see own gym", async () => {
    const db = forGym(prisma, A.gym.id);
    const all = await db.member.findMany();
    expect(all.length).toBe(2);
    expect(all.every((m) => m.gymId === A.gym.id)).toBe(true);

    expect(await db.member.findUnique({ where: { id: B.m1.id } })).toBeNull();
    expect(await db.member.findFirst({ where: { id: B.m1.id } })).toBeNull();
    await expect(db.member.findUniqueOrThrow({ where: { id: B.m1.id } })).rejects.toThrow();
    expect(await db.member.count({ where: { id: { in: [A.m1.id, B.m1.id] } } })).toBe(1);
    const agg = await db.staff.aggregate({ _count: { _all: true } });
    expect(agg._count._all).toBe(3);
    const groups = await db.member.groupBy({ by: ["gymId"], _count: true });
    expect(groups.map((g) => g.gymId)).toEqual([A.gym.id]);
  });

  it("an explicit gymId filter for another gym is overridden, not obeyed", async () => {
    const db = forGym(prisma, A.gym.id);
    const rows = await db.member.findMany({ where: { gymId: B.gym.id } });
    expect(rows.every((r) => r.gymId === A.gym.id)).toBe(true);
  });

  it("updates and deletes cannot touch another gym's rows", async () => {
    const db = forGym(prisma, A.gym.id);
    await expect(db.member.update({ where: { id: B.m1.id }, data: { name: "hacked" } })).rejects.toThrow();
    expect((await db.member.updateMany({ where: { id: B.m1.id }, data: { name: "hacked" } })).count).toBe(0);
    await expect(db.member.delete({ where: { id: B.m2.id } })).rejects.toThrow();
    expect((await db.member.deleteMany({ where: { id: B.m2.id } })).count).toBe(0);
    const still = await prisma.member.findUniqueOrThrow({ where: { id: B.m1.id } });
    expect(still.name).toBe("Member of T1");
  });

  it("creates are stamped with the gym; creating for another gym or moving rows throws", async () => {
    const db = forGym(prisma, A.gym.id);
    const created = await db.followUp.create({ data: { gymId: A.gym.id, memberId: A.m1.id, dueAt: new Date(), kind: "call" } });
    expect(created.gymId).toBe(A.gym.id);

    await expect(
      db.followUp.create({ data: { gymId: B.gym.id, memberId: B.m1.id, dueAt: new Date(), kind: "call" } }),
    ).rejects.toThrow(TenancyError);
    await expect(
      db.followUp.createMany({ data: [{ gymId: B.gym.id, memberId: B.m1.id, dueAt: new Date(), kind: "call" }] }),
    ).rejects.toThrow(TenancyError);
    await expect(db.member.update({ where: { id: A.m1.id }, data: { gymId: B.gym.id } })).rejects.toThrow(TenancyError);
    await expect(db.member.updateMany({ data: { gymId: B.gym.id } })).rejects.toThrow(TenancyError);
  });

  it("upsert cannot update another gym's row (creates in own gym instead, or fails on the unique key)", async () => {
    const db = forGym(prisma, A.gym.id);
    await expect(
      db.member.upsert({
        where: { id: B.m1.id },
        create: { gymId: A.gym.id, name: "New", phone: B.m1.phone },
        update: { name: "hacked" },
      }),
    ).resolves.toMatchObject({ gymId: A.gym.id, name: "New" });
    expect((await prisma.member.findUniqueOrThrow({ where: { id: B.m1.id } })).name).toBe("Member of T1");
  });

  it("the Gym model is limited to the gym's own row and cannot be created or deleted", async () => {
    const db = forGym(prisma, A.gym.id);
    expect(await db.gym.findMany()).toHaveLength(1);
    expect(await db.gym.findUnique({ where: { id: B.gym.id } })).toBeNull();
    await expect(db.gym.update({ where: { id: B.gym.id }, data: { name: "hacked" } })).rejects.toThrow();
    await expect(db.gym.create({ data: { name: "x", slug: "x-" + Date.now() } })).rejects.toThrow(TenancyError);
    await expect(db.gym.delete({ where: { id: A.gym.id } })).rejects.toThrow(TenancyError);
  });

  it("shared models are read-only through a scoped client", async () => {
    const db = forGym(prisma, A.gym.id);
    await expect(db.exercise.findMany({ take: 1 })).resolves.toBeDefined();
    await expect(db.exercise.create({ data: { key: "k" + Date.now(), name: "n", pattern: "p" } })).rejects.toThrow(TenancyError);
  });

  describe("roles inside a gym", () => {
    const staffActor = (s: { id: string; userId: string; gymId: string; role: "owner" | "trainer"; name: string }): Actor => ({
      kind: "staff", role: s.role, userId: s.userId, gymId: s.gymId, staffId: s.id, name: s.name,
    });

    it("owner sees every member; a trainer sees only assigned members", async () => {
      const db = forGym(prisma, A.gym.id);
      const owner = await listMembers({ actor: staffActor(A.owner), db });
      expect(owner.map((m) => m.id).sort()).toEqual(expect.arrayContaining([A.m1.id, A.m2.id]));
      const t1 = await listMembers({ actor: staffActor(A.t1), db });
      expect(t1.map((m) => m.id)).toEqual([A.m1.id]);
    });

    it("a trainer cannot open another trainer's member, and nobody can open another gym's member", async () => {
      const db = forGym(prisma, A.gym.id);
      expect(await getMember({ actor: staffActor(A.t1), db }, A.m2.id)).toBeNull();
      expect(await getMember({ actor: staffActor(A.t1), db }, A.m1.id)).not.toBeNull();
      expect(await getMember({ actor: staffActor(A.owner), db }, B.m1.id)).toBeNull();
    });

    it("a member sees only themselves", async () => {
      const db = forGym(prisma, A.gym.id);
      const me: Actor = { kind: "member", role: "member", userId: "u", gymId: A.gym.id, memberId: A.m1.id, name: "m" };
      expect((await listMembers({ actor: me, db })).map((m) => m.id)).toEqual([A.m1.id]);
      expect(await getMember({ actor: me, db }, A.m2.id)).toBeNull();
    });
  });
});
