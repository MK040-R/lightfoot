"use server";
import { revalidatePath } from "next/cache";
import { requireMember } from "@/lib/auth/context";
import type { FormState } from "@/app/gym/members/actions";
import { PlanError, logWorkout } from "@/lib/plans/service";

export async function logWorkoutAction(_: FormState, form: FormData): Promise<FormState> {
  const ctx = await requireMember();
  try {
    const r = await logWorkout(ctx, {
      dayIndex: Number(form.get("dayIndex")),
      done: form.getAll("done").map(Number),
      location: form.get("home") ? "home" : "gym",
    });
    revalidatePath("/me", "layout");
    return { ok: r.done === r.of ? `${r.dayName} done. Nice work.` : `Saved: ${r.done} of ${r.of} exercises.`, n: Date.now() };
  } catch (e) {
    if (e instanceof PlanError) return { error: e.message };
    throw e;
  }
}
