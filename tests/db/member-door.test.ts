import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { forGym } from "@/lib/db/scoped";
import type { Actor } from "@/lib/access";
import { hasDb, makeGym, testPrisma } from "../support/db";

vi.mock("@/lib/db/client", async () => {
  const support = await import("../support/db");
  return { prisma: support.hasDb ? support.testPrisma() : undefined, createPrismaClient: vi.fn() };
});

const phone = () => "9" + String(Math.floor(Math.random() * 1e9)).padStart(9, "0");
const fakeAdmin = () => ({
  createUser: vi.fn(async () => ({ data: { user: { id: randomUUID() } }, error: null })),
  updateUserById: vi.fn(async () => ({ data: { user: null }, error: null })),
    getUserById: vi.fn(async (id: string) => ({ data: { user: { id } }, error: null as { message: string } | null })),
});
const intake = { heightCm: 172, weightKg: 81.5, goal: "event_prep", goalNote: "Half marathon in March", conditions: [] as { key: string; detail?: string }[], agreeData: true };

describe.skipIf(!hasDb)("member door: QR sign-up", () => {
  const prisma = hasDb ? testPrisma() : (undefined as never);
  let G: Awaited<ReturnType<typeof makeGym>>;
  beforeAll(async () => {
    G = await makeGym(prisma, "join");
  });

  it("creates an enquiry with a login for a new phone", async () => {
    const { selfSignUp } = await import("@/lib/join");
    const admin = fakeAdmin();
    const p = phone();
    const out = await selfSignUp(prisma, G.gym, { name: "Asha Rao", phone: p, password: "secret12" }, admin as never);
    expect(out).toMatchObject({ ok: true, created: true, phone: "+91" + p });
    const m = await prisma.member.findFirstOrThrow({ where: { gymId: G.gym.id, phone: "+91" + p } });
    expect(m).toMatchObject({ status: "enquiry", source: "QR / link", name: "Asha Rao" });
    expect(m.userId).toBeTruthy();
    expect(admin.createUser).toHaveBeenCalledOnce();
    expect(await prisma.event.count({ where: { subjectId: m.id, type: "member.self_signup" } })).toBe(1);
    const lead = await prisma.event.findFirstOrThrow({ where: { subjectId: m.id, type: "member.lead_created" } });
    expect(lead.data).toEqual({ source: "QR / link" });
  });

  it("claims a lead the trainer added (no health data yet) instead of making a second record", async () => {
    const { selfSignUp } = await import("@/lib/join");
    const p = phone();
    const lead = await prisma.member.create({ data: { gymId: G.gym.id, name: "Lead Name", phone: "+91" + p, trainerId: G.t1.id } });
    const out = await selfSignUp(prisma, G.gym, { name: "Typed Name", phone: p, password: "secret12" }, fakeAdmin() as never);
    expect(out).toMatchObject({ ok: true, memberId: lead.id, created: false });
    expect(await prisma.member.count({ where: { gymId: G.gym.id, phone: "+91" + p } })).toBe(1);
  });

  it("won't let a phone number claim a record that already holds health data", async () => {
    const { selfSignUp } = await import("@/lib/join");
    const p = phone();
    const m = await prisma.member.create({ data: { gymId: G.gym.id, name: "Existing", phone: "+91" + p, status: "active" } });
    await prisma.intake.create({ data: { gymId: G.gym.id, memberId: m.id, heightCm: 160, weightKg: 60, goal: "weight_loss", screen: "green" } });
    const admin = fakeAdmin();
    const out = await selfSignUp(prisma, G.gym, { name: "Someone", phone: p, password: "secret12" }, admin as never);
    expect(out).toMatchObject({ ok: false, reason: "ask_trainer" });
    expect(admin.createUser).not.toHaveBeenCalled();
  });

  it("sends a number that already has a login to sign in, without touching its password", async () => {
    const { selfSignUp } = await import("@/lib/join");
    const p = phone();
    await prisma.user.create({ data: { id: randomUUID(), phone: "+91" + p, name: "Has Login" } });
    const admin = fakeAdmin();
    const out = await selfSignUp(prisma, G.gym, { name: "Has Login", phone: p, password: "secret12" }, admin as never);
    expect(out).toMatchObject({ ok: false, reason: "has_login" });
    expect(admin.updateUserById).not.toHaveBeenCalled();
    expect(admin.createUser).not.toHaveBeenCalled();
  });

  it("rejects bad input", async () => {
    const { selfSignUp } = await import("@/lib/join");
    expect(await selfSignUp(prisma, G.gym, { name: "A", phone: phone(), password: "secret12" })).toMatchObject({ ok: false, reason: "invalid" });
    expect(await selfSignUp(prisma, G.gym, { name: "Asha", phone: "12345", password: "secret12" })).toMatchObject({ ok: false, reason: "invalid" });
    expect(await selfSignUp(prisma, G.gym, { name: "Asha", phone: phone(), password: "123" })).toMatchObject({ ok: false, reason: "invalid" });
  });

  it("lets a member of another gym join with the same login", async () => {
    const { joinWithLogin } = await import("@/lib/join");
    const other = await makeGym(prisma, "join-other");
    const userId = randomUUID();
    const p = "+91" + phone();
    await prisma.user.create({ data: { id: userId, phone: p, name: "Two Gyms" } });
    await prisma.member.create({ data: { gymId: other.gym.id, name: "Two Gyms", phone: p, userId } });
    const out = await joinWithLogin(prisma, G.gym, userId);
    expect(out).toMatchObject({ ok: true, created: true });
    expect(await prisma.member.count({ where: { userId } })).toBe(2);
    // a staff login (no phone) can't join as a member
    expect(await joinWithLogin(prisma, G.gym, G.users.t1.id)).toMatchObject({ ok: false });
  });
});

describe.skipIf(!hasDb)("member door: intake, health screen, consent", () => {
  const prisma = hasDb ? testPrisma() : (undefined as never);
  let G: Awaited<ReturnType<typeof makeGym>>;
  const self = (m: typeof G.m1): Actor => ({ kind: "member", role: "member", userId: randomUUID(), gymId: m.gymId, memberId: m.id, name: m.name });
  const trainer = (s: typeof G.t1): Actor => ({ kind: "staff", role: "trainer", userId: s.userId, gymId: s.gymId, staffId: s.id, name: s.name });
  beforeAll(async () => {
    G = await makeGym(prisma, "intake");
  });

  it("saves the member's own intake with screen, rules version and both consent rows", async () => {
    const { saveIntake } = await import("@/lib/intake/save");
    const { RULES_VERSION } = await import("@/config/rules");
    const db = forGym(prisma, G.gym.id);
    const out = await saveIntake({ actor: self(G.m1), db }, G.m1.id, { ...intake, conditions: [{ key: "knee_pain" }, { key: "chronic_other", detail: "PCOS" }] });
    expect(out.screen).toBe("amber");
    const row = await prisma.intake.findUniqueOrThrow({ where: { id: out.intakeId } });
    expect(row).toMatchObject({ givenVia: "self", rulesVersion: RULES_VERSION, goalNote: "Half marathon in March" });
    expect(Number(row.weightKg)).toBe(81.5);
    expect(row.conditions).toEqual([{ key: "knee_pain" }, { key: "chronic_other", detail: "PCOS" }]);
    const consents = await prisma.consent.findMany({ where: { memberId: G.m1.id }, orderBy: { kind: "asc" } });
    expect(consents.map((c) => [c.kind, c.wordingVersion, c.givenVia])).toEqual([
      ["data_health", "data_health.v1", "self"],
      ["test_recording", "test_recording.v1", "self"],
    ]);
  });

  it("doesn't repeat consent rows on an update, and keeps every intake", async () => {
    const { saveIntake } = await import("@/lib/intake/save");
    const db = forGym(prisma, G.gym.id);
    await saveIntake({ actor: self(G.m1), db }, G.m1.id, intake);
    expect(await prisma.consent.count({ where: { memberId: G.m1.id } })).toBe(2);
    expect(await prisma.intake.count({ where: { memberId: G.m1.id } })).toBe(2);
  });

  it("marks red and records why", async () => {
    const { saveIntake } = await import("@/lib/intake/save");
    const db = forGym(prisma, G.gym.id);
    const out = await saveIntake({ actor: trainer(G.t2), db }, G.m2.id, { ...intake, conditions: [{ key: "chest_pain" }] });
    expect(out.screen).toBe("red");
    const ev = await prisma.event.findFirstOrThrow({ where: { subjectId: G.m2.id, type: "intake.recorded" } });
    expect(ev.data).toMatchObject({ screen: "red", via: "trainer", redReasons: ["chest_pain"] });
  });

  it("lets a trainer record intake only for their own members, and a member only for themselves", async () => {
    const { saveIntake } = await import("@/lib/intake/save");
    const db = forGym(prisma, G.gym.id);
    await expect(saveIntake({ actor: trainer(G.t1), db }, G.m2.id, intake)).rejects.toThrow("Member not found");
    await expect(saveIntake({ actor: self(G.m1), db }, G.m2.id, intake)).rejects.toThrow("Member not found");
  });

  it("refuses an intake without the data tick", async () => {
    const { saveIntake } = await import("@/lib/intake/save");
    await expect(saveIntake({ actor: self(G.m1), db: forGym(prisma, G.gym.id) }, G.m1.id, { ...intake, agreeData: false })).rejects.toThrow(/Tick the box/);
  });
});
