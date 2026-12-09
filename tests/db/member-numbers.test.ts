import { beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { forGym } from "@/lib/db/scoped";
import type { Actor } from "@/lib/access";
import { hasDb, makeGym, testPrisma } from "../support/db";
import { createLead } from "@/lib/members/service";
import { sell } from "@/lib/memberships/service";
import { listMemberTable } from "@/lib/members/queries";

describe.skipIf(!hasDb)("member IDs and the members table", () => {
  const prisma = hasDb ? testPrisma() : (undefined as never);
  let A: Awaited<ReturnType<typeof makeGym>>;
  const staff = (s: { id: string; userId: string; gymId: string; role: "owner" | "trainer"; name: string }) => ({
    actor: { kind: "staff", role: s.role, userId: s.userId, gymId: s.gymId, staffId: s.id, name: s.name } as Extract<Actor, { kind: "staff" }>,
    db: forGym(prisma, s.gymId),
  });
  const phone = () => "9" + String(Math.floor(Math.random() * 1e9)).padStart(9, "0");

  beforeAll(async () => {
    A = await makeGym(prisma, "numbers");
  });

  it("a gym's prefix comes from its name", async () => {
    const g = await prisma.gym.create({ data: { name: "Iron Republic Fitness, Baner", slug: `ir-${randomUUID().slice(0, 8)}` } });
    expect(g.memberPrefix).toBe("IR");
    const one = await prisma.gym.create({ data: { name: "Fitzone", slug: `fz-${randomUUID().slice(0, 8)}` } });
    expect(one.memberPrefix).toBe("FI");
  });

  it("members are numbered per gym, in order, without gaps or repeats under concurrency", async () => {
    const before = await prisma.member.findMany({ where: { gymId: A.gym.id }, orderBy: { memberNo: "asc" }, select: { memberNo: true } });
    expect(before.map((m) => m.memberNo)).toEqual([1, 2]);
    const owner = staff(A.owner);
    await Promise.all(Array.from({ length: 8 }, (_, i) => createLead(owner, { name: `Lead ${i}`, phone: phone() })));
    const all = await prisma.member.findMany({ where: { gymId: A.gym.id }, orderBy: { memberNo: "asc" }, select: { memberNo: true } });
    expect(all.map((m) => m.memberNo)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    const other = await makeGym(prisma, "numbers-b");
    expect([other.m1.memberNo, other.m2.memberNo].sort()).toEqual([1, 2]);
  });

  it("the table rows carry ID, plan, PT, dues and visits; trainers see no money", async () => {
    const owner = staff(A.owner);
    const plan = await prisma.membershipPlan.create({ data: { gymId: A.gym.id, name: "3 months", durationDays: 90, pricePaise: 450000 } });
    const pt = await prisma.ptPackage.create({ data: { gymId: A.gym.id, name: "PT 12", sessions: 12, validDays: 60, pricePaise: 600000 } });
    const now = new Date("2026-12-09T06:00:00Z");
    await sell(owner, A.m1.id, { planId: plan.id, packageId: pt.id, startsOn: "2026-12-01", payment: { amountPaise: 450000, method: "cash" } }, now);
    await prisma.visit.create({ data: { gymId: A.gym.id, memberId: A.m1.id, day: new Date("2026-12-08T00:00:00Z"), method: "trainer" } });

    const { rows } = await listMemberTable(owner, now);
    const r = rows.find((x) => x.id === A.m1.id)!;
    expect(r.code).toMatch(/^[A-Z]{2}-0001$/);
    expect(r).toMatchObject({ plan: "3 months", pt: true, ptLeft: 12, joinedOn: "2026-12-01", endsOn: "2027-02-28", duePaise: 600000, lastVisit: "2026-12-08", lastTest: null, retestDue: null });

    const t = await listMemberTable(staff(A.t1), now);
    expect(t.rows.map((x) => x.id)).toEqual([A.m1.id]);
    expect(t.rows[0]!.duePaise).toBeNull();
  });
});
