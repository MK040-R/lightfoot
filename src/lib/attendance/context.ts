import "server-only";
import type { Actor } from "@/lib/access";
import { getUserId } from "@/lib/auth/context";
import { listActors } from "@/lib/auth/resolve";
import { prisma } from "@/lib/db/client";
import { forGym, type GymDb } from "@/lib/db/scoped";

/**
 * The signed-in user's member role at one gym, for the gym's check-in QR (/check-in/<slug>).
 * A person can be a member at two gyms; the QR on the wall decides which one, not the last gym
 * they opened. Null if not signed in or not a member there.
 */
export async function memberAtGym(gymId: string): Promise<{ actor: Extract<Actor, { kind: "member" }>; db: GymDb } | null> {
  const userId = await getUserId();
  if (!userId) return null;
  const actor = (await listActors(prisma, userId)).find((a): a is Extract<Actor, { kind: "member" }> => a.kind === "member" && a.gymId === gymId);
  return actor ? { actor, db: forGym(prisma, gymId) } : null;
}
