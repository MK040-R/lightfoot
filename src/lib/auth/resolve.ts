import type { PrismaClient } from "@/generated/prisma/client";
import type { Actor } from "@/lib/access";

/** Every gym role a signed-in user holds. Staff roles come first. Uses the bare client on purpose:
 *  this is how we learn which gym to fence to. */
export async function listActors(prisma: PrismaClient, userId: string): Promise<Actor[]> {
  const [staff, members] = await Promise.all([
    prisma.staff.findMany({ where: { userId, active: true }, orderBy: { createdAt: "asc" } }),
    prisma.member.findMany({
      where: { userId, status: { notIn: ["gone", "closed"] } },
      orderBy: { createdAt: "asc" },
    }),
  ]);
  return [
    ...staff.map((s): Actor => ({ kind: "staff", role: s.role, userId, gymId: s.gymId, staffId: s.id, name: s.name })),
    ...members.map((m): Actor => ({ kind: "member", role: "member", userId, gymId: m.gymId, memberId: m.id, name: m.name })),
  ];
}

/** Pick the actor for this request: the chosen gym (cookie) if the user belongs to it,
 *  otherwise their first role. `want` limits to staff or member actors. */
export function pickActor(actors: Actor[], want: "staff" | "member" | "any", preferredGymId?: string): Actor | null {
  const pool = want === "any" ? actors : actors.filter((a) => a.kind === want);
  return pool.find((a) => a.gymId === preferredGymId) ?? pool[0] ?? null;
}

export function homeFor(actor: Actor): string {
  return actor.kind === "member" ? "/me" : "/gym";
}
