import { beforeAll, describe, expect, it } from "vitest";
import { forGym } from "@/lib/db/scoped";
import type { Actor } from "@/lib/access";
import { hasDb, makeGym, testPrisma } from "../support/db";
import { listTemplates } from "@/lib/plans/queries";
import { archiveTemplate, assignTemplate, copyTemplate, currentPlan, logWorkout, removeMemberPlan, saveTemplate, type TemplateInput } from "@/lib/plans/service";

describe.skipIf(!hasDb)("workout plans", () => {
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
  const input = (over: Partial<TemplateInput> = {}): TemplateInput => ({
    name: "Beginner full body", goal: "strength_fitness", level: "beginner", notes: null, sharing: "private", sharedWith: [],
    content: {
      days: [
        { name: "Day A", items: [
          { ref: "lib:goblet_squat", name: "Goblet squat", sets: 3, reps: "10", restS: 90, perSide: false, note: "" },
          { ref: "eq:leg_press_45", name: "Leg press 45", sets: 3, reps: "12", restS: 90, perSide: false, note: "" },
        ] },
        { name: "Day B", items: [{ ref: "custom", name: "Skipping", sets: null, reps: "5 min", restS: null, perSide: false, note: "" }] },
      ],
    },
    ...over,
  });

  beforeAll(async () => {
    A = await makeGym(prisma, "plans-a");
    B = await makeGym(prisma, "plans-b");
  });

  it("validates content", async () => {
    await expect(saveTemplate(staff(A.t1), null, input({ name: "x" }))).rejects.toThrow(/name/);
    await expect(saveTemplate(staff(A.t1), null, input({ content: { days: [{ name: "Day 1", items: [] }] } }))).rejects.toThrow(/at least one exercise/);
    await expect(saveTemplate(staff(A.t1), null, input({ content: { days: [{ name: "D", items: [{ ref: "lib:nope", name: "Nope", sets: 1, reps: "1", restS: null, perSide: false, note: "" }] }] } }))).rejects.toThrow(/isn't in the exercise list/);
    await expect(saveTemplate(staff(A.t1), null, input({ sharing: "some", sharedWith: [] }))).rejects.toThrow(/at least one trainer/);
  });

  it("sharing decides who sees a plan; only the author or owner edits; anyone who sees can copy", async () => {
    const priv = await saveTemplate(staff(A.t1), null, input({ name: "T1 private" }));
    const some = await saveTemplate(staff(A.t1), null, input({ name: "T1 to T2", sharing: "some", sharedWith: [A.t2.id, B.t1.id] }));
    expect(some.sharedWith).toEqual([A.t2.id]); // other gym's trainer dropped
    const t2 = (await listTemplates(staff(A.t2))).map((r) => r.name);
    expect(t2).toContain("T1 to T2");
    expect(t2).not.toContain("T1 private");
    expect((await listTemplates(staff(A.owner))).map((r) => r.name)).toEqual(expect.arrayContaining(["T1 private", "T1 to T2"]));
    expect(await listTemplates(staff(B.owner))).toHaveLength(0);
    await expect(saveTemplate(staff(A.t2), some.id, input({ name: "hijack" }))).rejects.toThrow(/Make a copy/);
    await expect(saveTemplate(staff(A.t2), priv.id, input())).rejects.toThrow(/not found/);
    await saveTemplate(staff(A.owner), priv.id, input({ name: "T1 private v2" }));
    const copy = await copyTemplate(staff(A.t2), some.id);
    expect(copy).toMatchObject({ authorId: A.t2.id, sharing: "private", copiedFrom: some.id, name: "T1 to T2 (copy)" });
  });

  it("assigning copies the plan to members in scope; a new plan retires the old one", async () => {
    const t = await saveTemplate(staff(A.t1), null, input({ name: "Assign me", sharing: "gym" }));
    const r = await assignTemplate(staff(A.t1), t.id, [A.m1.id, A.m2.id]);
    expect(r).toEqual({ given: 1, skipped: 1 }); // m2 belongs to t2
    const cur = await currentPlan(forGym(prisma, A.gym.id), A.m1.id);
    expect(cur).toMatchObject({ name: "Assign me", templateId: t.id, version: 1 });
    // Editing the plan later does not change the member's copy.
    await saveTemplate(staff(A.t1), t.id, input({ name: "Assign me", content: { days: [{ name: "Only", items: [{ ref: "custom", name: "Walk", sets: null, reps: "20 min", restS: null, perSide: false, note: "" }] }] } }));
    expect((await currentPlan(forGym(prisma, A.gym.id), A.m1.id))!.plan.days).toHaveLength(2);
    const t2plan = await saveTemplate(staff(A.t2), null, input({ name: "Other" }));
    await expect(assignTemplate(staff(A.t2), t2plan.id, [A.m1.id])).resolves.toEqual({ given: 0, skipped: 1 });
    await assignTemplate(staff(A.owner), t2plan.id, [A.m1.id]);
    expect(await prisma.planVersion.count({ where: { plan: { memberId: A.m1.id }, status: "approved" } })).toBe(1);
    expect((await currentPlan(forGym(prisma, A.gym.id), A.m1.id))!.name).toBe("Other");
    await archiveTemplate(staff(A.t2), t2plan.id);
    await expect(assignTemplate(staff(A.owner), t2plan.id, [A.m1.id])).rejects.toThrow(/archived/);
  });

  it("members log a workout once per plan day per day; removing the plan hides it", async () => {
    const t = await saveTemplate(staff(A.t2), null, input({ name: "Log me" }));
    await assignTemplate(staff(A.t2), t.id, [A.m2.id]);
    const me = asMember({ id: A.m2.id, gymId: A.gym.id, name: "m2" });
    await expect(logWorkout(me, { dayIndex: 0, done: [], location: "gym" })).rejects.toThrow(/Tick at least one/);
    await expect(logWorkout(me, { dayIndex: 5, done: [0], location: "gym" })).rejects.toThrow(/Pick a day/);
    expect(await logWorkout(me, { dayIndex: 0, done: [0, 9], location: "gym" })).toEqual({ done: 1, of: 2, dayName: "Day A" });
    await logWorkout(me, { dayIndex: 0, done: [0, 1], location: "home" });
    const logs = await prisma.sessionLog.findMany({ where: { memberId: A.m2.id } });
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({ location: "home", exercisesDone: { day: 0, dayName: "Day A" } });
    await removeMemberPlan(staff(A.t2), A.m2.id);
    expect(await currentPlan(forGym(prisma, A.gym.id), A.m2.id)).toBeNull();
    await expect(logWorkout(me, { dayIndex: 0, done: [0], location: "gym" })).rejects.toThrow(/don't have a plan/);
  });
});
