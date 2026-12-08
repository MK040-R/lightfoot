import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

/**
 * The bare Prisma client. Do NOT import this in routes, server actions or pages:
 * use `forGym()` from "@/lib/db/scoped" (via the auth context) so every query is fenced to a gym.
 * Allowed users: the scoped client itself, auth context resolution (finding which gyms a
 * signed-in user belongs to), the shared exercise library, the engine webhook, cron jobs, seed.
 */
export function createPrismaClient(connectionString = process.env.DATABASE_URL) {
  if (!connectionString) throw new Error("DATABASE_URL is not set");
  return new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
}

const globalForPrisma = globalThis as unknown as { __lightfootPrisma?: PrismaClient };

export const prisma: PrismaClient = globalForPrisma.__lightfootPrisma ?? createPrismaClient();
if (process.env.NODE_ENV !== "production") globalForPrisma.__lightfootPrisma = prisma;
