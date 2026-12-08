import { randomUUID } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

export const hasDb = Boolean(process.env.TEST_DATABASE_URL);

let client: PrismaClient | undefined;
export function testPrisma(): PrismaClient {
  client ??= new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.TEST_DATABASE_URL! }) });
  return client;
}

/** A fresh gym with an owner, two trainers and one member per trainer. */
export async function makeGym(prisma: PrismaClient, label: string) {
  const tag = `${label}-${randomUUID().slice(0, 8)}`;
  const gym = await prisma.gym.create({ data: { name: `Gym ${tag}`, slug: tag } });
  const mkUser = (name: string) => prisma.user.create({ data: { id: randomUUID(), email: `${name}-${tag}@test.local`, name } });
  const [ou, t1u, t2u] = await Promise.all([mkUser("owner"), mkUser("t1"), mkUser("t2")]);
  const owner = await prisma.staff.create({ data: { gymId: gym.id, userId: ou.id, role: "owner", name: "Owner " + tag } });
  const t1 = await prisma.staff.create({ data: { gymId: gym.id, userId: t1u.id, role: "trainer", name: "Trainer One" } });
  const t2 = await prisma.staff.create({ data: { gymId: gym.id, userId: t2u.id, role: "trainer", name: "Trainer Two" } });
  const phone = () => "+919" + String(Math.floor(Math.random() * 1e9)).padStart(9, "0");
  const m1 = await prisma.member.create({ data: { gymId: gym.id, name: "Member of T1", phone: phone(), trainerId: t1.id, status: "active" } });
  const m2 = await prisma.member.create({ data: { gymId: gym.id, name: "Member of T2", phone: phone(), trainerId: t2.id, status: "active" } });
  return { gym, owner, t1, t2, m1, m2, users: { owner: ou, t1: t1u, t2: t2u } };
}
