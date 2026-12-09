import "server-only";
import { z } from "zod";
import { can, type Actor } from "@/lib/access";
import type { GymDb } from "@/lib/db/scoped";
import { recordEvent } from "@/lib/events";
import { ITEM_BY_KEY, MAX_QUANTITY, type HaveItem } from "./equipment";
import { SetupError } from "./profile";

const listSchema = z.array(z.object({ key: z.string().min(1).max(64), quantity: z.number().int().min(1).max(MAX_QUANTITY).nullable() })).max(1000);

/**
 * Replace the gym's equipment list. Each entry is an item key from the catalogue and an
 * optional count. Unknown keys are refused; a count on an item that is not countable is dropped.
 */
export async function saveEquipment(ctx: { actor: Actor; db: GymDb }, items: HaveItem[]) {
  if (!can(ctx.actor, "gym.settings")) throw new SetupError("Only the owner can change equipment");
  const parsed = listSchema.safeParse(items);
  if (!parsed.success) throw new SetupError("Counts must be whole numbers from 1 to 999");
  const want = new Map<string, number | null>();
  for (const { key, quantity } of parsed.data) want.set(key, ITEM_BY_KEY.get(key)?.unit ? quantity : null);
  const bad = [...want.keys()].filter((k) => !ITEM_BY_KEY.has(k));
  if (bad.length) throw new SetupError(`Unknown equipment: ${bad.join(", ")}`);

  const before = new Map((await ctx.db.gymEquipment.findMany({ select: { equipmentKey: true, quantity: true } })).map((r) => [r.equipmentKey, r.quantity]));
  const added = [...want.keys()].filter((k) => !before.has(k));
  const removed = [...before.keys()].filter((k) => !want.has(k));
  const recounted = [...want].filter(([k, q]) => before.has(k) && before.get(k) !== q).map(([k]) => k);
  if (!added.length && !removed.length && !recounted.length) return { added, removed, recounted };

  if (removed.length) await ctx.db.gymEquipment.deleteMany({ where: { equipmentKey: { in: removed } } });
  if (added.length) {
    await ctx.db.gymEquipment.createMany({
      data: added.map((equipmentKey) => ({ gymId: ctx.actor.gymId, equipmentKey, quantity: want.get(equipmentKey) ?? null })),
      skipDuplicates: true,
    });
  }
  for (const k of recounted) await ctx.db.gymEquipment.updateMany({ where: { equipmentKey: k }, data: { quantity: want.get(k) ?? null } });

  await recordEvent(ctx.db, ctx.actor.gymId, { type: "gym.equipment_updated", subjectType: "gym", subjectId: ctx.actor.gymId, actorId: ctx.actor.userId, data: { added, removed, recounted } });
  return { added, removed, recounted };
}
