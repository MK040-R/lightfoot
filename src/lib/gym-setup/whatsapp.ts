import "server-only";
import { can, type Actor } from "@/lib/access";
import type { GymDb } from "@/lib/db/scoped";
import { recordEvent } from "@/lib/events";
import { normalizeIndianPhone } from "@/lib/auth/phone";
import { SetupError } from "./profile";

/**
 * The gym's own WhatsApp number (decided 10 Dec 2026: what works today, no Business API yet).
 * Members see a "WhatsApp us" button that opens a chat with this number. Messages staff send
 * from Lightfoot still open WhatsApp on whichever phone they press on; sending from the gym's
 * number means using a phone (or a linked device) signed in to the gym's WhatsApp Business app.
 * `whatsappStatus` stays "not_connected" until automatic sending through the Business Platform exists.
 */
export async function saveGymWhatsapp(ctx: { actor: Actor; db: GymDb }, raw: string) {
  if (!can(ctx.actor, "gym.settings")) throw new SetupError("Only the owner can change gym settings");
  const t = raw.trim();
  const number = t ? normalizeIndianPhone(t) : null;
  if (t && !number) return { ok: false as const, error: "Enter a 10-digit Indian mobile number." };
  await ctx.db.gym.update({ where: { id: ctx.actor.gymId }, data: { whatsappNumber: number } });
  await recordEvent(ctx.db, ctx.actor.gymId, { type: "gym.whatsapp_updated", subjectType: "gym", subjectId: ctx.actor.gymId, actorId: ctx.actor.userId, data: { set: Boolean(number) } });
  return { ok: true as const, number };
}
