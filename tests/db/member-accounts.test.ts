import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { forGym } from "@/lib/db/scoped";
import type { Actor } from "@/lib/access";
import { hasDb, makeGym, testPrisma } from "../support/db";

vi.mock("@/lib/db/client", async () => {
  const support = await import("../support/db");
  return { prisma: support.hasDb ? support.testPrisma() : undefined, createPrismaClient: vi.fn() };
});

describe.skipIf(!hasDb)("member logins (phone + password, reset by trainer)", () => {
  const prisma = hasDb ? testPrisma() : (undefined as never);
  let G: Awaited<ReturnType<typeof makeGym>>;
  const fakeAdmin = () => ({
    createUser: vi.fn(async () => ({ data: { user: { id: randomUUID() } }, error: null })),
    updateUserById: vi.fn(async () => ({ data: { user: null }, error: null })),
    getUserById: vi.fn(async (id: string) => ({ data: { user: { id } }, error: null as { message: string } | null })),
  });
  const trainer = (s: typeof G.t1): Actor => ({ kind: "staff", role: "trainer", userId: s.userId, gymId: s.gymId, staffId: s.id, name: s.name });

  beforeAll(async () => {
    G = await makeGym(prisma, "acct");
  });

  it("creates a login for the trainer's own member and links it", async () => {
    const { setMemberPassword } = await import("@/lib/auth/member-accounts");
    const admin = fakeAdmin();
    const { userId } = await setMemberPassword({ actor: trainer(G.t1), db: forGym(prisma, G.gym.id) }, G.m1.id, "secret12", admin as never);
    expect(admin.createUser).toHaveBeenCalledWith(expect.objectContaining({ email: expect.stringMatching(/^919\d{9}@/), email_confirm: true }));
    expect((await prisma.member.findUniqueOrThrow({ where: { id: G.m1.id } })).userId).toBe(userId);
    expect(await prisma.event.count({ where: { subjectId: G.m1.id, type: "member.login_created" } })).toBe(1);
  });

  it("resets an existing login instead of creating a second one", async () => {
    const { setMemberPassword } = await import("@/lib/auth/member-accounts");
    const admin = fakeAdmin();
    await setMemberPassword({ actor: trainer(G.t1), db: forGym(prisma, G.gym.id) }, G.m1.id, "newpass1", admin as never);
    expect(admin.createUser).not.toHaveBeenCalled();
    expect(admin.updateUserById).toHaveBeenCalledOnce();
  });

  it("makes the missing login under the same id when the member's users row has none", async () => {
    const { setMemberPassword } = await import("@/lib/auth/member-accounts");
    const admin = fakeAdmin();
    admin.getUserById.mockResolvedValueOnce({ data: { user: null as never }, error: { message: "User not found" } });
    const before = (await prisma.member.findUniqueOrThrow({ where: { id: G.m1.id } })).userId!;
    const { userId } = await setMemberPassword({ actor: trainer(G.t1), db: forGym(prisma, G.gym.id) }, G.m1.id, "again123", admin as never);
    expect(userId).toBe(before);
    expect(admin.createUser).toHaveBeenCalledWith(expect.objectContaining({ id: before, password: "again123", email_confirm: true }));
    expect(admin.updateUserById).not.toHaveBeenCalled();
  });

  it("refuses another trainer's member, and short passwords", async () => {
    const { setMemberPassword } = await import("@/lib/auth/member-accounts");
    const db = forGym(prisma, G.gym.id);
    await expect(setMemberPassword({ actor: trainer(G.t1), db }, G.m2.id, "secret12", fakeAdmin() as never)).rejects.toThrow("Member not found");
    await expect(setMemberPassword({ actor: trainer(G.t2), db }, G.m2.id, "123", fakeAdmin() as never)).rejects.toThrow(/at least/);
  });
});
