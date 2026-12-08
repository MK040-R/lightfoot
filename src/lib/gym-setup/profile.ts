import "server-only";
import { z } from "zod";
import { can, type Actor } from "@/lib/access";
import type { GymDb } from "@/lib/db/scoped";
import { recordEvent } from "@/lib/events";
import { normalizeIndianPhone } from "@/lib/auth/phone";
import { hoursSchema } from "./hours";

export class SetupError extends Error {}

const optionalNumber = (min: number, max: number) =>
  z.union([z.literal("").transform(() => null), z.coerce.number().min(min).max(max)]).nullable();

export const profileSchema = z.object({
  name: z.string().trim().min(2, "Enter the gym's name").max(80),
  address: z.string().trim().max(200).transform((v) => v || null),
  phone: z.string().trim().transform((v, c) => {
    if (!v) return null;
    const n = normalizeIndianPhone(v);
    if (!n) c.addIssue({ code: "custom", message: "Enter a 10-digit Indian mobile number" });
    return n;
  }),
  latitude: optionalNumber(-90, 90),
  longitude: optionalNumber(-180, 180),
  hours: hoursSchema,
}).refine((p) => (p.latitude === null) === (p.longitude === null), { message: "Enter both latitude and longitude, or neither", path: ["latitude"] });

export type ProfileInput = z.input<typeof profileSchema>;

export async function saveGymProfile(ctx: { actor: Actor; db: GymDb }, input: unknown) {
  if (!can(ctx.actor, "gym.settings")) throw new SetupError("Only the owner can change gym settings");
  const parsed = profileSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, errors: z.flattenError(parsed.error).fieldErrors };
  const data = parsed.data;
  await ctx.db.gym.update({ where: { id: ctx.actor.gymId }, data });
  await recordEvent(ctx.db, ctx.actor.gymId, { type: "gym.profile_updated", subjectType: "gym", subjectId: ctx.actor.gymId, actorId: ctx.actor.userId });
  return { ok: true as const };
}
