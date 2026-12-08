import "server-only";
import { memberScope, type Actor } from "@/lib/access";
import type { GymDb } from "@/lib/db/scoped";
import { conditionSchema, type ConditionEntry } from "./schema";

/** The member's current intake (the latest one), with conditions parsed. Null if none yet. */
export async function latestIntake(ctx: { actor: Actor; db: GymDb }, memberId: string) {
  const row = await ctx.db.intake.findFirst({
    where: { memberId, member: memberScope(ctx.actor) },
    orderBy: { createdAt: "desc" },
  });
  if (!row) return null;
  const conditions = (Array.isArray(row.conditions) ? row.conditions : [])
    .map((c) => conditionSchema.safeParse(c))
    .filter((r) => r.success)
    .map((r) => r.data as ConditionEntry);
  return { ...row, heightCm: Number(row.heightCm), weightKg: Number(row.weightKg), conditions };
}
