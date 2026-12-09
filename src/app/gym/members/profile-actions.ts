"use server";
import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth/context";
import { AttendanceError, markVisit, removeVisit } from "@/lib/attendance/service";
import { ProfileError, addNote, deleteNote, saveIdentity } from "@/lib/profile/service";
import { setMemberPhoto } from "@/lib/profile/photo";
import type { FormState } from "./actions";

/** Attendance, identity, notes and photo actions for the staff member profile and the check-ins screen. */

const str = (form: FormData, key: string) => String(form.get(key) ?? "").trim();

async function run(fn: () => Promise<FormState>): Promise<FormState> {
  try {
    const out = await fn();
    revalidatePath("/gym", "layout");
    return { ...out, n: Date.now() };
  } catch (e) {
    if (e instanceof AttendanceError || e instanceof ProfileError) return { error: e.message };
    throw e;
  }
}

export async function markVisitAction(_: FormState, form: FormData): Promise<FormState> {
  const ctx = await requireStaff();
  return run(async () => {
    const r = await markVisit(ctx, str(form, "memberId"));
    return { ok: r.status === "already" ? "Already checked in today." : "Checked in for today." };
  });
}

export async function removeVisitAction(_: FormState, form: FormData): Promise<FormState> {
  const ctx = await requireStaff();
  return run(async () => {
    await removeVisit(ctx, str(form, "visitId"));
    return { ok: "Check-in removed." };
  });
}

export async function saveIdentityAction(_: FormState, form: FormData): Promise<FormState> {
  const ctx = await requireStaff();
  return run(async () => {
    const r = await saveIdentity(ctx, str(form, "memberId"), Object.fromEntries(form));
    if (!r.ok) return { error: Object.values(r.errors).flat().filter(Boolean)[0] ?? "Check the details." };
    return { ok: r.changed.length ? "Saved." : "No change." };
  });
}

export async function addNoteAction(_: FormState, form: FormData): Promise<FormState> {
  const ctx = await requireStaff();
  return run(async () => {
    await addNote(ctx, str(form, "memberId"), str(form, "body"));
    return { ok: "Note added." };
  });
}

export async function deleteNoteAction(_: FormState, form: FormData): Promise<FormState> {
  const ctx = await requireStaff();
  return run(async () => {
    await deleteNote(ctx, str(form, "noteId"));
    return { ok: "Deleted." };
  });
}

export async function setPhotoAction(_: FormState, form: FormData): Promise<FormState> {
  const ctx = await requireStaff();
  return run(async () => {
    const file = form.get("photo");
    const remove = str(form, "remove") === "1";
    if (!remove && !(file instanceof File && file.size > 0)) return { error: "Pick a photo first." };
    try {
      await setMemberPhoto(ctx, str(form, "memberId"), remove ? null : (file as File));
    } catch (e) {
      if (e instanceof ProfileError) throw e;
      console.error("setMemberPhoto failed", e);
      return { error: "Couldn't save the photo just now. Try again in a minute." };
    }
    return { ok: remove ? "Photo removed." : "Photo saved." };
  });
}
