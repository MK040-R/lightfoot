"use server";
import { revalidatePath } from "next/cache";
import { requireMember } from "@/lib/auth/context";
import { ProfileError, saveIdentity } from "@/lib/profile/service";
import { setMemberPhoto } from "@/lib/profile/photo";
import type { FormState } from "@/app/gym/members/actions";

/** The member edits their own date of birth, gender, emergency contact and photo. */
export async function saveMyIdentityAction(_: FormState, form: FormData): Promise<FormState> {
  const ctx = await requireMember();
  try {
    const r = await saveIdentity(ctx, ctx.actor.memberId, Object.fromEntries(form));
    if (!r.ok) return { error: Object.values(r.errors).flat().filter(Boolean)[0] ?? "Check the details." };
    revalidatePath("/me", "layout");
    return { ok: r.changed.length ? "Saved." : "No change.", n: Date.now() };
  } catch (e) {
    if (e instanceof ProfileError) return { error: e.message };
    throw e;
  }
}

export async function setMyPhotoAction(_: FormState, form: FormData): Promise<FormState> {
  const ctx = await requireMember();
  const file = form.get("photo");
  const remove = String(form.get("remove") ?? "") === "1";
  if (!remove && !(file instanceof File && file.size > 0)) return { error: "Pick a photo first." };
  try {
    await setMemberPhoto(ctx, ctx.actor.memberId, remove ? null : (file as File));
  } catch (e) {
    if (e instanceof ProfileError) return { error: e.message };
    console.error("setMemberPhoto failed", e);
    return { error: "Couldn't save the photo just now. Try again in a minute." };
  }
  revalidatePath("/me", "layout");
  return { ok: remove ? "Photo removed." : "Photo saved.", n: Date.now() };
}
