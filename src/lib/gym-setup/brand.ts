import "server-only";
import { z } from "zod";
import { can, type Actor } from "@/lib/access";
import type { GymDb } from "@/lib/db/scoped";
import { recordEvent } from "@/lib/events";
import { normalizeHex } from "@/lib/brand/color";
import { SetupError } from "./profile";

/**
 * The gym's brand (Settings → Brand): short name, colour, logo. Members see these everywhere;
 * Lightfoot stays as "Powered by Lightfoot".
 */

export const LOGO_MAX_BYTES = 400 * 1024;
export const LOGO_MAX_SIDE = 1024;

export const brandSchema = z.object({
  displayName: z.string().trim().max(24, "Keep it to 24 characters so it fits under the app icon").transform((v) => v || null),
  brandColor: z.string().trim().transform((v, c) => {
    if (!v) return null;
    const hex = normalizeHex(v);
    if (!hex) c.addIssue({ code: "custom", message: "Pick a colour, or type it as #RRGGBB" });
    return hex;
  }),
});
export type BrandInput = z.input<typeof brandSchema>;

type Ctx = { actor: Actor; db: GymDb };

export async function saveGymBrand(ctx: Ctx, input: unknown) {
  if (!can(ctx.actor, "gym.settings")) throw new SetupError("Only the owner can change gym settings");
  const parsed = brandSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, errors: z.flattenError(parsed.error).fieldErrors };
  await ctx.db.gym.update({ where: { id: ctx.actor.gymId }, data: parsed.data });
  await recordEvent(ctx.db, ctx.actor.gymId, { type: "gym.brand_updated", subjectType: "gym", subjectId: ctx.actor.gymId, actorId: ctx.actor.userId, data: parsed.data });
  return { ok: true as const };
}

/** Width and height from a PNG's header, or null if the bytes aren't a PNG. */
export function pngSize(bytes: Uint8Array): { width: number; height: number } | null {
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (bytes.length < 24 || sig.some((b, i) => bytes[i] !== b)) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (String.fromCharCode(...bytes.slice(12, 16)) !== "IHDR") return null;
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

/**
 * Store the logo, or remove it with `file` null. The browser has already turned whatever the owner
 * picked (PNG, JPEG, SVG…) into a PNG of at most 1024 px and worked out whether it's a dark or a light
 * logo; here we only accept a real PNG within the limits.
 */
export async function setGymLogo(ctx: Ctx, file: File | null, tone: string | null) {
  if (!can(ctx.actor, "gym.settings")) throw new SetupError("Only the owner can change gym settings");
  const gymId = ctx.actor.gymId;
  if (!file) {
    await ctx.db.gymLogo.deleteMany({});
    await ctx.db.gym.update({ where: { id: gymId }, data: { logoTone: null, logoVersion: { increment: 1 } } });
    await recordEvent(ctx.db, gymId, { type: "gym.logo_removed", subjectType: "gym", subjectId: gymId, actorId: ctx.actor.userId });
    return;
  }
  if (file.size > LOGO_MAX_BYTES) throw new SetupError("That logo is too large. Try a smaller file.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const size = pngSize(bytes);
  if (!size) throw new SetupError("Couldn't read that image. Use a PNG, JPEG, WebP or SVG.");
  if (size.width > LOGO_MAX_SIDE || size.height > LOGO_MAX_SIDE || !size.width || !size.height) throw new SetupError("That logo is too large. Try a smaller file.");
  const logoTone = tone === "light" ? "light" : "dark";
  const data = { data: bytes, contentType: "image/png", width: size.width, height: size.height };
  await ctx.db.gymLogo.upsert({ where: { gymId }, create: { ...data, gymId }, update: data });
  await ctx.db.gym.update({ where: { id: gymId }, data: { logoTone, logoVersion: { increment: 1 } } });
  await recordEvent(ctx.db, gymId, { type: "gym.logo_set", subjectType: "gym", subjectId: gymId, actorId: ctx.actor.userId, data: { ...size, tone: logoTone } });
}
