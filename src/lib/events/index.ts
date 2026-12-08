import type { Prisma } from "@/generated/prisma/client";
import type { GymDb } from "@/lib/db/scoped";

/** Every change of state writes one event (design rule 8). Dashboard, digests and audit read from here. */
export function recordEvent(
  db: GymDb,
  gymId: string,
  e: { type: string; subjectType: string; subjectId?: string; actorId?: string | null; data?: Prisma.InputJsonValue },
) {
  return db.event.create({ data: { type: e.type, subjectType: e.subjectType, subjectId: e.subjectId, actorId: e.actorId ?? null, data: e.data ?? {}, gymId } });
}
