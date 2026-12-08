import "server-only";
import { can, type Actor } from "@/lib/access";
import type { GymDb } from "@/lib/db/scoped";
import { recordEvent } from "@/lib/events";
import { EQUIPMENT_KEYS } from "./equipment";
import { SetupError } from "./profile";

/** Replace the gym's equipment list. Unknown keys are refused. */
export async function saveEquipment(ctx: { actor: Actor; db: GymDb }, keys: string[]) {
  if (!can(ctx.actor, "gym.settings")) throw new SetupError("Only the owner can change equipment");
  const want = [...new Set(keys)];
  const bad = want.filter((k) => !EQUIPMENT_KEYS.includes(k));
  if (bad.length) throw new SetupError(`Unknown equipment: ${bad.join(", ")}`);
  const before = (await ctx.db.gymEquipment.findMany({ select: { equipmentKey: true } })).map((r) => r.equipmentKey);
  const added = want.filter((k) => !before.includes(k));
  const removed = before.filter((k) => !want.includes(k));
  if (!added.length && !removed.length) return { added, removed };
  if (removed.length) await ctx.db.gymEquipment.deleteMany({ where: { equipmentKey: { in: removed } } });
  if (added.length) await ctx.db.gymEquipment.createMany({ data: added.map((equipmentKey) => ({ gymId: ctx.actor.gymId, equipmentKey })), skipDuplicates: true });
  await recordEvent(ctx.db, ctx.actor.gymId, { type: "gym.equipment_updated", subjectType: "gym", subjectId: ctx.actor.gymId, actorId: ctx.actor.userId, data: { added, removed } });
  return { added, removed };
}
