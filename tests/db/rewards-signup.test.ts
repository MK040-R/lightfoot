import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { forGym } from "@/lib/db/scoped";
import type { Actor } from "@/lib/access";
import { hasDb, makeGym, testPrisma } from "../support/db";

vi.mock("@/lib/db/client", async () => {
  const support = await import("../support/db");
  return { prisma: support.hasDb ? support.testPrisma() : undefined, createPrismaClient: vi.fn() };
});

describe.skipIf(!hasDb)("check-in rewards, gym WhatsApp number, gym sign-up", () => {
  const prisma = hasDb ? testPrisma() : (undefined as never);
  let G: Awaited<ReturnType<typeof makeGym>>;
  type Staff = Extract<Actor, { kind: "staff" }>;
  type Mem = Extract<Actor, { kind: "member" }>;
  const owner = (): Staff => ({ kind: "staff", role: "owner", userId: G.owner.userId, gymId: G.gym.id, staffId: G.owner.id, name: G.owner.name });
  const t2 = (): Staff => ({ kind: "staff", role: "trainer", userId: G.t2.userId, gymId: G.gym.id, staffId: G.t2.id, name: G.t2.name });
  const m1 = (): Mem => ({ kind: "member", role: "member", userId: randomUUID(), gymId: G.gym.id, memberId: G.m1.id, name: G.m1.name });
  const ctx = <A extends Actor>(a: A) => ({ actor: a, db: forGym(prisma, G.gym.id), gym: { id: G.gym.id } });
  const earn = (n: number) =>
    prisma.pointsEntry.createMany({ data: Array.from({ length: n }, (_, i) => ({ gymId: G.gym.id, memberId: G.m1.id, points: 1, reason: `check_in:test-${randomUUID()}-${i}` })) });

  beforeAll(async () => {
    G = await makeGym(prisma, "rewards");
  });

  it("lets only the owner set rewards up, and checks the numbers", async () => {
    const R = await import("@/lib/rewards/service");
    await expect(R.saveReward(ctx(t2()), { name: "Shake", cost: 10 })).rejects.toThrow(R.RewardError);
    await expect(R.saveReward(ctx(owner()), { name: "Shake", cost: 0 })).rejects.toThrow(/whole number/);
    await expect(R.saveReward(ctx(owner()), { name: "Shake", cost: 10, stock: -1 })).rejects.toThrow(/0 or more/);
    expect(await R.addRewards(ctx(owner()), [{ name: "Protein shake", cost: 10 }, { name: "Gym T-shirt", cost: 30, stock: 1 }])).toBe(2);
    expect((await R.listRewards(ctx(owner()), true)).map((r) => r.name)).toEqual(["Protein shake", "Gym T-shirt"]);
  });

  it("takes the points off at request time, and refuses what the member can't afford", async () => {
    const R = await import("@/lib/rewards/service");
    const [shake, shirt] = await R.listRewards(ctx(owner()), true);
    await expect(R.requestReward(ctx(m1()), shake!.id)).rejects.toThrow(/10 points/);
    await earn(12);
    const red = await R.requestReward(ctx(m1()), shake!.id);
    expect(red.points).toBe(10);
    expect(await R.pointsBalance(ctx(owner()), G.m1.id)).toBe(2);
    await expect(R.requestReward(ctx(m1()), shake!.id)).rejects.toThrow(/10 points/); // no double spend
    // stock: one T-shirt, taken once
    await earn(60);
    await R.requestReward(ctx(m1()), shirt!.id);
    await expect(R.requestReward(ctx(m1()), shirt!.id)).rejects.toThrow(/run out/);
    expect((await prisma.reward.findUniqueOrThrow({ where: { id: shirt!.id } })).stock).toBe(0);
  });

  it("caps open requests per member", async () => {
    const R = await import("@/lib/rewards/service");
    const [shake] = await R.listRewards(ctx(owner()), true);
    await R.requestReward(ctx(m1()), shake!.id); // third open request
    await expect(R.requestReward(ctx(m1()), shake!.id)).rejects.toThrow(/waiting to be collected/);
  });

  it("only shows a trainer their own members' requests, and lets the desk hand over or cancel with a refund", async () => {
    const R = await import("@/lib/rewards/service");
    expect(await R.waitingRequests(ctx(t2()))).toHaveLength(0); // m1 belongs to trainer one
    const waiting = await R.waitingRequests(ctx(owner()));
    expect(waiting).toHaveLength(3);
    await expect(R.handOver(ctx(t2()), waiting[0]!.id)).rejects.toThrow(/not found/);
    await R.handOver(ctx(owner()), waiting[0]!.id);
    await expect(R.handOver(ctx(owner()), waiting[0]!.id)).rejects.toThrow(/Already handed over/);

    const shirtReq = waiting.find((w) => w.reward.name === "Gym T-shirt")!;
    const before = await R.pointsBalance(ctx(owner()), G.m1.id);
    await R.cancelRequest(ctx(m1()), shirtReq.id);
    expect(await R.pointsBalance(ctx(owner()), G.m1.id)).toBe(before + 30);
    expect((await prisma.reward.findUniqueOrThrow({ where: { id: shirtReq.rewardId } })).stock).toBe(1);
  });

  it("saves the gym's WhatsApp number, owner only, and clears it", async () => {
    const { saveGymWhatsapp } = await import("@/lib/gym-setup/whatsapp");
    await expect(saveGymWhatsapp(ctx(t2()), "98765 43210")).rejects.toThrow(/owner/);
    expect(await saveGymWhatsapp(ctx(owner()), "12345")).toMatchObject({ ok: false });
    expect(await saveGymWhatsapp(ctx(owner()), "098765 43210")).toEqual({ ok: true, number: "+919876543210" });
    expect((await prisma.gym.findUniqueOrThrow({ where: { id: G.gym.id } })).whatsappNumber).toBe("+919876543210");
    expect(await saveGymWhatsapp(ctx(owner()), "")).toEqual({ ok: true, number: null });
  });

  describe("gym sign-up", () => {
    const secret = () => randomUUID(); // a runtime value, never a password-like literal
    const fakeAuth = () => ({
      createUser: vi.fn(async () => ({ data: { user: { id: randomUUID() } }, error: null as { message: string } | null })),
      deleteUser: vi.fn(async () => ({ data: {}, error: null })),
    });
    const form = (over: Record<string, string> = {}) => ({
      ownerName: "Kiran Rao", email: `kiran-${randomUUID().slice(0, 8)}@example.com`, password: secret(),
      gymName: "Iron Republic", city: "Baner, Pune", phone: "98765 43210", ...over,
    });

    it("makes the login, the gym and the owner role, with a free web name", async () => {
      const { signUpGym } = await import("@/lib/signup/gym");
      const name = `Flex Zone ${randomUUID().slice(0, 6)}`;
      const auth = fakeAuth();
      const a = await signUpGym(form({ gymName: name }), { auth: auth as never, prisma, code: null });
      const b = await signUpGym(form({ gymName: name }), { auth: auth as never, prisma, code: null });
      if (!a.ok || !b.ok) throw new Error("sign-up failed");
      expect(b.slug).toBe(`${a.slug}-2`);
      const staff = await prisma.staff.findFirstOrThrow({ where: { gymId: a.gymId }, include: { gym: true } });
      expect(staff).toMatchObject({ role: "owner", name: "Kiran Rao" });
      expect(staff.gym).toMatchObject({ name, address: "Baner, Pune", phone: "+919876543210" });
      expect(staff.gym.memberPrefix).not.toBe("");
    });

    it("refuses an email that already has a login, a wrong invite code and bots", async () => {
      const { signUpGym } = await import("@/lib/signup/gym");
      const auth = fakeAuth();
      const taken = await signUpGym(form({ email: G.users.owner.email! }), { auth: auth as never, prisma, code: null });
      expect(taken).toMatchObject({ ok: false, errors: { email: [expect.stringMatching(/already has a Lightfoot login/)] } });
      expect(await signUpGym(form({ code: "nope" }), { auth: auth as never, prisma, code: "pilot" })).toMatchObject({ ok: false, errors: { code: expect.any(Array) } });
      expect(await signUpGym(form({ website: "http://spam" }), { auth: auth as never, prisma, code: null })).toMatchObject({ ok: false });
      expect(await signUpGym(form({ phone: "123" }), { auth: auth as never, prisma, code: null })).toMatchObject({ ok: false, errors: { phone: expect.any(Array) } });
      expect(auth.createUser).not.toHaveBeenCalled();
    });

    it("removes the login again if the gym can't be saved", async () => {
      const { signUpGym } = await import("@/lib/signup/gym");
      const auth = fakeAuth();
      const id = randomUUID();
      auth.createUser.mockResolvedValueOnce({ data: { user: { id } }, error: null });
      await prisma.user.create({ data: { id, email: `clash-${id}@example.com` } }); // the users row already exists: insert fails
      const res = await signUpGym(form(), { auth: auth as never, prisma, code: null });
      expect(res).toMatchObject({ ok: false, error: expect.stringMatching(/couldn't set up/) });
      expect(auth.deleteUser).toHaveBeenCalledWith(id);
    });
  });
});
