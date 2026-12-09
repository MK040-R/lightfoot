import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { forGym } from "@/lib/db/scoped";
import type { Actor } from "@/lib/access";
import { DEFAULT_HOURS } from "@/lib/gym-setup/hours";
import { hasDb, makeGym, testPrisma } from "../support/db";

vi.mock("@/lib/db/client", async () => {
  const support = await import("../support/db");
  return { prisma: support.hasDb ? support.testPrisma() : undefined, createPrismaClient: vi.fn() };
});

describe.skipIf(!hasDb)("setup guide: progress, starter prices, trainer list, finish", () => {
  const prisma = hasDb ? testPrisma() : (undefined as never);
  let G: Awaited<ReturnType<typeof makeGym>>;
  const owner = (): Extract<Actor, { kind: "staff" }> => ({ kind: "staff", role: "owner", userId: G.owner.userId, gymId: G.gym.id, staffId: G.owner.id, name: G.owner.name });
  const trainer = (): Extract<Actor, { kind: "staff" }> => ({ kind: "staff", role: "trainer", userId: G.t1.userId, gymId: G.gym.id, staffId: G.t1.id, name: G.t1.name });
  const ctx = (a = owner()) => ({ actor: a, db: forGym(prisma, G.gym.id), gym: { id: G.gym.id } });
  const fakeAdmin = () => ({
    createUser: vi.fn(async () => ({ data: { user: { id: randomUUID() } }, error: null })),
    updateUserById: vi.fn(async () => ({ data: { user: null }, error: null })),
    getUserById: vi.fn(async (id: string) => ({ data: { user: { id } }, error: null as { message: string } | null })),
  });

  beforeAll(async () => {
    G = await makeGym(prisma, "guide");
  });

  it("reads progress from the gym's own rows", async () => {
    const { setupProgress } = await import("@/lib/gym-setup/progress");
    const before = await setupProgress(ctx());
    expect(before.finished).toBe(false);
    await prisma.gym.update({ where: { id: G.gym.id }, data: { address: "Baner, Pune", hours: DEFAULT_HOURS } });
    const after = await setupProgress(ctx());
    expect(after.steps.find((s) => s.id === "gym")!.done).toBe(true);
    expect(after.blank).toBe(false);
    expect(after.firstOpen).not.toBe("gym");
  });

  it("adds ticked starter plans and packages, and refuses missing prices", async () => {
    const { addStarters } = await import("@/lib/gym-setup/finish");
    const { SalesError } = await import("@/lib/memberships/service");
    await expect(addStarters(ctx(), [{ kind: "plan", name: "1 month", days: 30, price: "" }])).rejects.toThrow(/price for 1 month/);
    await expect(addStarters(ctx(trainer()), [{ kind: "plan", name: "1 month", days: 30, price: "1500" }])).rejects.toThrow(SalesError);
    expect(await addStarters(ctx(), [
      { kind: "plan", name: "1 month", days: 30, price: "1,500" },
      { kind: "plan", name: "12 months", days: 365, price: "₹12000" },
      { kind: "package", name: "PT 12 sessions", sessions: 12, days: 45, price: "9600" },
    ])).toEqual({ plans: 2, packages: 1 });
    const plans = await prisma.membershipPlan.findMany({ where: { gymId: G.gym.id }, orderBy: { durationDays: "asc" } });
    expect(plans.map((p) => [p.name, p.durationDays, p.pricePaise])).toEqual([["1 month", 30, 150000], ["12 months", 365, 1200000]]);
    expect(await prisma.ptPackage.count({ where: { gymId: G.gym.id, sessions: 12, validDays: 45, pricePaise: 960000 } })).toBe(1);
  });

  it("adds a list of trainers, each with their own password, row by row", async () => {
    const { importTrainers } = await import("@/lib/gym-setup/trainers");
    const auth = fakeAdmin();
    const tag = randomUUID().slice(0, 8);
    const res = await importTrainers(ctx(), [
      { name: "Rohit Kale", email: `rohit-${tag}@example.com`, phone: "98765 43210", specialities: "Strength, fat loss", ptPrice: "800" },
      { name: "Aditi Joshi", email: `aditi-${tag}@example.com`, phone: "", specialities: "", ptPrice: "" },
      { name: "Rohit again", email: `ROHIT-${tag}@example.com`, phone: "", specialities: "", ptPrice: "" },
      { name: "X", email: `x-${tag}@example.com`, phone: "", specialities: "", ptPrice: "" },
    ], auth as never);
    expect(res.map((r) => r.ok)).toEqual([true, true, false, false]);
    const [a, b] = res as Extract<(typeof res)[number], { ok: true }>[];
    expect(a!.phone).toBe("+919876543210");
    expect(a!.password).toMatch(/^[A-Za-z2-9]{10}$/);
    expect(a!.password).not.toBe(b!.password);
    expect(res[2]).toMatchObject({ error: "Same email as a row above" });
    expect(auth.createUser).toHaveBeenCalledTimes(2);
    const rohit = await prisma.staff.findFirstOrThrow({ where: { gymId: G.gym.id, name: "Rohit Kale" } });
    expect(rohit).toMatchObject({ role: "trainer", specialities: ["Strength", "fat loss"], ptPricePaise: 80000 });
    await expect(importTrainers(ctx(trainer()), [], auth as never)).rejects.toThrow(/owner/);
  });

  it("finishes and reopens the guide, owner only", async () => {
    const { setSetupDone } = await import("@/lib/gym-setup/finish");
    await setSetupDone(ctx(), true);
    expect((await prisma.gym.findUniqueOrThrow({ where: { id: G.gym.id } })).setupDoneAt).toBeInstanceOf(Date);
    await setSetupDone(ctx(), false);
    expect((await prisma.gym.findUniqueOrThrow({ where: { id: G.gym.id } })).setupDoneAt).toBeNull();
    await expect(setSetupDone(ctx(trainer()), true)).rejects.toThrow(/owner/);
  });
});
