import "server-only";
import { randomUUID } from "node:crypto";
import { memberScope, type Actor } from "@/lib/access";
import type { GymDb } from "@/lib/db/scoped";
import { recordEvent } from "@/lib/events";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { ProfileError } from "./service";

/**
 * Member profile photos, in a private Supabase Storage bucket. The browser shrinks the photo to
 * at most 512 px before upload; the server checks type and size, stores it under the gym's folder
 * and shows it through short-lived signed links (design rule: buckets private, signed URLs).
 */
export const PHOTO_BUCKET = "member-photos";
export const PHOTO_MAX_BYTES = 600 * 1024;
const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

let bucketReady = false;
async function ensureBucket(admin: ReturnType<typeof createSupabaseAdminClient>) {
  if (bucketReady) return;
  const { data } = await admin.storage.getBucket(PHOTO_BUCKET);
  if (!data) {
    const { error } = await admin.storage.createBucket(PHOTO_BUCKET, { public: false, fileSizeLimit: PHOTO_MAX_BYTES, allowedMimeTypes: Object.keys(TYPES) });
    if (error && !/already exists/i.test(error.message)) throw error;
  }
  bucketReady = true;
}

type Ctx = { actor: Actor; db: GymDb };

export async function setMemberPhoto(ctx: Ctx, memberId: string, file: File | null) {
  const m = await ctx.db.member.findFirst({ where: { AND: [{ id: memberId }, memberScope(ctx.actor)] }, select: { id: true, photoPath: true } });
  if (!m) throw new ProfileError("Member not found, or not assigned to you.");
  const admin = createSupabaseAdminClient();
  await ensureBucket(admin);

  let path: string | null = null;
  if (file) {
    const ext = TYPES[file.type];
    if (!ext) throw new ProfileError("Use a JPEG, PNG or WebP photo.");
    if (file.size > PHOTO_MAX_BYTES) throw new ProfileError("That photo is too large. Try another one.");
    path = `${ctx.actor.gymId}/${m.id}/${randomUUID()}.${ext}`;
    const { error } = await admin.storage.from(PHOTO_BUCKET).upload(path, file, { contentType: file.type, upsert: false });
    if (error) throw error;
  }
  await ctx.db.member.update({ where: { id: m.id }, data: { photoPath: path } });
  if (m.photoPath) await admin.storage.from(PHOTO_BUCKET).remove([m.photoPath]); // best effort; the row no longer points at it
  await recordEvent(ctx.db, ctx.actor.gymId, {
    type: path ? "member.photo_set" : "member.photo_removed", subjectType: "member", subjectId: m.id, actorId: ctx.actor.userId, data: { by: ctx.actor.kind },
  });
}

/** A signed link to show a stored photo for an hour, or null (no photo, or storage not reachable). */
export async function photoUrl(path: string | null | undefined): Promise<string | null> {
  if (!path) return null;
  try {
    const { data } = await createSupabaseAdminClient().storage.from(PHOTO_BUCKET).createSignedUrl(path, 3600);
    return data?.signedUrl ?? null;
  } catch {
    return null; // e.g. SUPABASE_SECRET_KEY not set locally: fall back to initials
  }
}
