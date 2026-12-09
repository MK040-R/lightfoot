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

// Test passwords are generated so no password-like literal sits in the repo.
const PW = randomUUID().replace(/-/g, "").slice(0, 12);

describe.skipIf(!hasDb)("gym setup: profile, equipment, trainers", () => {
  const prisma = hasDb ? testPrisma() : (undefined as never);
  let G: Awaited<ReturnType<typeof makeGym>>;
  let Other: Awaited<ReturnType<typeof makeGym>>;
  const owner = (): Actor => ({ kind: "staff", role: "owner", userId: G.owner.userId, gymId: G.gym.id, staffId: G.owner.id, name: G.owner.name });
  const trainer = (): Actor => ({ kind: "staff", role: "trainer", userId: G.t1.userId, gymId: G.gym.id, staffId: G.t1.id, name: G.t1.name });
  const ctx = (a: Actor) => ({ actor: a, db: forGym(prisma, G.gym.id) });
  const fakeAdmin = () => ({
    createUser: vi.fn(async () => ({ data: { user: { id: randomUUID() } }, error: null })),
    updateUserById: vi.fn(async () => ({ data: { user: null }, error: null })),
    getUserById: vi.fn(async (id: string) => ({ data: { user: { id } }, error: null as { message: string } | null })),
  });

  beforeAll(async () => {
    G = await makeGym(prisma, "setup");
    Other = await makeGym(prisma, "setup-other");
  });

  it("saves the profile with a normalised phone and hours, owner only", async () => {
    const { saveGymProfile, SetupError } = await import("@/lib/gym-setup/profile");
    const input = { name: "Iron Republic", address: "Baner, Pune", phone: "98220 41187", latitude: "18.559", longitude: "73.786", hours: DEFAULT_HOURS };
    expect(await saveGymProfile(ctx(owner()), input)).toEqual({ ok: true });
    const gym = await prisma.gym.findUniqueOrThrow({ where: { id: G.gym.id } });
    expect(gym).toMatchObject({ name: "Iron Republic", phone: "+919822041187", latitude: 18.559, longitude: 73.786 });
    expect(gym.hours).toEqual(DEFAULT_HOURS);
    await expect(saveGymProfile(ctx(trainer()), input)).rejects.toThrow(SetupError);
    const badPhone = await saveGymProfile(ctx(owner()), { ...input, phone: "12345" });
    expect(!badPhone.ok && Object.keys(badPhone.errors)).toEqual(["phone"]);
    const halfLocation = await saveGymProfile(ctx(owner()), { ...input, latitude: "18.5", longitude: "" });
    expect(!halfLocation.ok && Object.keys(halfLocation.errors)).toEqual(["latitude"]);
  });

  it("replaces equipment with counts and refuses unknown keys", async () => {
    const { saveEquipment } = await import("@/lib/gym-setup/equipment-save");
    const q = (key: string, quantity: number | null = null) => ({ key, quantity });
    expect(await saveEquipment(ctx(owner()), [q("dumbbell", 20), q("bench")])).toEqual({ added: ["dumbbell", "bench"], removed: [], recounted: [] });
    expect(await saveEquipment(ctx(owner()), [q("dumbbell", 24), q("rack"), q("wall", 3)])).toEqual({ added: ["rack", "wall"], removed: ["bench"], recounted: ["dumbbell"] });
    const rows = await prisma.gymEquipment.findMany({ where: { gymId: G.gym.id }, orderBy: { equipmentKey: "asc" } });
    // wall space is not countable, so its count is dropped
    expect(rows.map((r) => [r.equipmentKey, r.quantity])).toEqual([["dumbbell", 24], ["rack", null], ["wall", null]]);
    await expect(saveEquipment(ctx(owner()), [q("laser")])).rejects.toThrow(/Unknown/);
    await expect(saveEquipment(ctx(owner()), [q("treadmill", 0)])).rejects.toThrow(/1 to 999/);
    await expect(saveEquipment(ctx(trainer()), [])).rejects.toThrow(/owner/);
    expect(await prisma.gymEquipment.count({ where: { gymId: Other.gym.id } })).toBe(0);
  });

  it("adds a trainer with a new login, in paise, and records an event", async () => {
    const { addTrainer } = await import("@/lib/gym-setup/trainers");
    const admin = fakeAdmin();
    const email = `new-${randomUUID().slice(0, 6)}@test.local`;
    const res = await addTrainer(ctx(owner()), { name: "Sana Shaikh", email: email.toUpperCase(), password: PW, bio: "", specialities: "Strength, mobility, Strength", ptPrice: "850" }, admin as never);
    expect(res.ok).toBe(true);
    expect(admin.createUser).toHaveBeenCalledWith(expect.objectContaining({ email, password: PW, email_confirm: true }));
    const s = await prisma.staff.findUniqueOrThrow({ where: { id: res.ok ? res.staffId : "" }, include: { user: true } });
    expect(s).toMatchObject({ gymId: G.gym.id, role: "trainer", ptPricePaise: 85000, specialities: ["Strength", "mobility"], active: true });
    expect(s.user.email).toBe(email);
    expect(await prisma.event.count({ where: { subjectId: s.id, type: "staff.added" } })).toBe(1);

    const again = await addTrainer(ctx(owner()), { name: "Sana Again", email, password: PW, bio: "", specialities: "", ptPrice: "" }, fakeAdmin() as never);
    expect(again).toMatchObject({ ok: false, errors: { email: [expect.stringMatching(/already on your team/)] } });
  });

  it("reuses an existing login (someone who trains at another gym) without touching their password", async () => {
    const { addTrainer } = await import("@/lib/gym-setup/trainers");
    const admin = fakeAdmin();
    const res = await addTrainer(ctx(owner()), { name: "Shared Coach", email: Other.users.t1.email!, password: PW, bio: "", specialities: "", ptPrice: "" }, admin as never);
    expect(res).toMatchObject({ ok: true, reusedLogin: true });
    expect(admin.createUser).not.toHaveBeenCalled();
    expect(admin.updateUserById).not.toHaveBeenCalled();
  });

  it("validates fields and blocks trainers from adding trainers", async () => {
    const { addTrainer, TrainerError } = await import("@/lib/gym-setup/trainers");
    const res = await addTrainer(ctx(owner()), { name: "A", email: "nope", password: PW.slice(0, 5), bio: "", specialities: "", ptPrice: "-1" }, fakeAdmin() as never);
    expect(res.ok).toBe(false);
    expect(Object.keys(!res.ok ? res.errors ?? {} : {}).sort()).toEqual(["email", "name", "password", "ptPrice"]);
    await expect(addTrainer(ctx(trainer()), {}, fakeAdmin() as never)).rejects.toThrow(TrainerError);
  });

  it("resets a password only for a login used only at this gym", async () => {
    const { resetTrainerPassword } = await import("@/lib/gym-setup/trainers");
    const admin = fakeAdmin();
    expect(await resetTrainerPassword(ctx(owner()), G.t2.id, PW, admin as never)).toEqual({ ok: true, created: false });
    expect(admin.updateUserById).toHaveBeenCalledWith(G.t2.userId, { password: PW });
    const shared = await prisma.staff.findFirstOrThrow({ where: { gymId: G.gym.id, userId: Other.users.t1.id } });
    expect(await resetTrainerPassword(ctx(owner()), shared.id, PW, fakeAdmin() as never)).toMatchObject({ ok: false, error: expect.stringMatching(/elsewhere/) });
    // another gym's trainer is invisible
    await expect(resetTrainerPassword(ctx(owner()), Other.t2.id, PW, fakeAdmin() as never)).rejects.toThrow(/not found/);
  });

  it("gives a login to a trainer whose row has none (seeded by SQL), keeping the same id", async () => {
    const { resetTrainerPassword } = await import("@/lib/gym-setup/trainers");
    const admin = fakeAdmin();
    admin.getUserById.mockResolvedValueOnce({ data: { user: null as never }, error: { message: "User not found" } });
    expect(await resetTrainerPassword(ctx(owner()), G.t2.id, PW, admin as never)).toEqual({ ok: true, created: true });
    const email = (await prisma.user.findUniqueOrThrow({ where: { id: G.t2.userId } })).email;
    expect(admin.createUser).toHaveBeenCalledWith(expect.objectContaining({ id: G.t2.userId, email, password: PW, email_confirm: true }));
    expect(admin.updateUserById).not.toHaveBeenCalled();
    expect(await prisma.event.count({ where: { subjectId: G.t2.id, type: "staff.login_created" } })).toBe(1);
  });

  it("turns a trainer off and back on; off means no sign-in to this gym", async () => {
    const { setTrainerActive, updateTrainerProfile } = await import("@/lib/gym-setup/trainers");
    const { listActors } = await import("@/lib/auth/resolve");
    expect(await setTrainerActive(ctx(owner()), G.t1.id, false)).toEqual({ ok: true, assignedMembers: 1 });
    expect(await listActors(prisma, G.t1.userId)).toEqual([]);
    await setTrainerActive(ctx(owner()), G.t1.id, true);
    expect(await listActors(prisma, G.t1.userId)).toHaveLength(1);
    expect(await updateTrainerProfile(ctx(owner()), G.t1.id, { name: "Rahul Patil", bio: "Strength coach", specialities: "", ptPrice: "" })).toEqual({ ok: true });
    await expect(setTrainerActive(ctx(owner()), G.owner.id, false)).rejects.toThrow(/not found/); // the owner isn't a trainer row
  });
});

describe.skipIf(!hasDb)("member import", () => {
  const prisma = hasDb ? testPrisma() : (undefined as never);
  let G: Awaited<ReturnType<typeof makeGym>>;
  const owner = (): Actor => ({ kind: "staff", role: "owner", userId: G.owner.userId, gymId: G.gym.id, staffId: G.owner.id, name: G.owner.name });
  const ctx = (a: Actor = owner()) => ({ actor: a, db: forGym(prisma, G.gym.id) });
  const today = new Date("2026-12-08T06:00:00Z");

  beforeAll(async () => {
    G = await makeGym(prisma, "import");
  });

  const rows = () => [
    { row: 2, name: "priya  deshmukh", phone: "98220 41187", status: "Member", trainer: "trainer one", joined: "05/01/2026", endsOn: "04/01/2027" },
    { row: 3, name: "Kunal Joshi", phone: "+91 97655 40812", status: "PT", trainer: "Nobody", endsOn: "soon" },
    { row: 4, name: "Old Timer", phone: "9028177415", endsOn: "01/06/2026" },
    { row: 5, name: "Copy Cat", phone: "9822041187" },
    { row: 6, name: "Bad Phone", phone: "12345" },
    { row: 7, phone: "9876543210" },
    { row: 8, name: "Zumba Fan", phone: "9876500000", status: "zumba" },
    { row: 9, name: "Trial Visitor", phone: "9876511111", status: "trial", joined: "01/01/2030" },
  ];

  it("checks rows without writing", async () => {
    const { checkImport } = await import("@/lib/import/members");
    const existing = await prisma.member.findFirstOrThrow({ where: { gymId: G.gym.id } });
    const check = await checkImport(ctx(), [...rows(), { row: 10, name: "Already", phone: existing.phone }], today);
    expect(check.ready.map((r) => r.row)).toEqual([2, 3, 4, 9]);
    expect(check.ready[0]).toMatchObject({ name: "Priya Deshmukh", phone: "+919822041187", status: "active", trainerName: "Trainer One", joined: "2026-01-05", endsOn: "2027-01-04" });
    expect(check.ready[1]).toMatchObject({ track: "pt", trainerId: null, endsOn: null });
    expect(check.ready[1]!.notes).toHaveLength(2);
    expect(check.ready[2]).toMatchObject({ status: "lapsed" });
    expect(check.ready[3]).toMatchObject({ status: "trial", joined: null });
    expect(check.alreadyHere.map((r) => r.row)).toEqual([10]);
    expect(check.problems.map((p) => [p.row, p.reason])).toEqual([
      [5, "Same phone number as row 2"],
      [6, expect.stringMatching(/10-digit/)],
      [7, "No name"],
      [8, expect.stringMatching(/not recognised/)],
    ]);
    expect(await prisma.member.count({ where: { gymId: G.gym.id } })).toBe(2);
  });

  it("imports ready rows with subscriptions, and a second run adds nothing", async () => {
    const { importMembers } = await import("@/lib/import/members");
    const res = await importMembers(ctx(), rows(), today);
    expect(res.created).toBe(4);
    const priya = await prisma.member.findFirstOrThrow({ where: { gymId: G.gym.id, phone: "+919822041187" }, include: { subscriptions: true } });
    expect(priya).toMatchObject({ source: "import", trainerId: G.t1.id, status: "active" });
    expect(priya.createdAt.toISOString()).toBe("2026-01-04T18:30:00.000Z");
    expect(priya.subscriptions).toHaveLength(1);
    expect(priya.subscriptions[0]).toMatchObject({ status: "active", planId: null });
    const old = await prisma.member.findFirstOrThrow({ where: { gymId: G.gym.id, phone: "+919028177415" }, include: { subscriptions: true } });
    expect(old.subscriptions[0]).toMatchObject({ status: "ended" });
    expect(await prisma.event.count({ where: { gymId: G.gym.id, type: "members.imported" } })).toBe(1);

    const again = await importMembers(ctx(), rows(), today);
    expect(again.created).toBe(0);
    expect(again.alreadyHere).toBe(5); // row 5 shares Priya's phone, so now it's "already here" too
  });

  it("is owner only and caps the size", async () => {
    const { checkImport, ImportError } = await import("@/lib/import/members");
    const t: Actor = { kind: "staff", role: "trainer", userId: G.t1.userId, gymId: G.gym.id, staffId: G.t1.id, name: "T" };
    await expect(checkImport(ctx(t), [])).rejects.toThrow(ImportError);
    await expect(checkImport(ctx(), Array.from({ length: 4001 }, (_, i) => ({ row: i + 2 })))).rejects.toThrow(/At most/);
  });
});
