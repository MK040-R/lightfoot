"use server";
import { redirect } from "next/navigation";
import { requireMember } from "@/lib/auth/context";
import { IntakeError, saveIntake } from "@/lib/intake/save";
import type { IntakeFormState } from "@/components/intake/intake-form";

export async function saveMyIntake(_: IntakeFormState, form: FormData): Promise<IntakeFormState> {
  const ctx = await requireMember();
  let payload: unknown;
  try {
    payload = JSON.parse(String(form.get("payload") ?? ""));
  } catch {
    return { error: "Something went wrong. Try again." };
  }
  try {
    await saveIntake(ctx, ctx.actor.memberId, payload);
  } catch (e) {
    if (e instanceof IntakeError) return { error: e.message };
    throw e;
  }
  redirect("/me?welcome=1");
}
