"use server";
import { revalidatePath } from "next/cache";
import { requireMember } from "@/lib/auth/context";
import type { FormState } from "@/app/gym/members/actions";
import { RewardError, cancelRequest, requestReward } from "@/lib/rewards/service";

export async function requestRewardAction(_: FormState, form: FormData): Promise<FormState> {
  const ctx = await requireMember();
  try {
    await requestReward(ctx, String(form.get("id") ?? ""));
    revalidatePath("/me", "layout");
    return { ok: "Done. Show this screen at the front desk to collect it.", n: Date.now() };
  } catch (e) {
    if (e instanceof RewardError) return { error: e.message };
    throw e;
  }
}

export async function cancelMyRewardAction(_: FormState, form: FormData): Promise<FormState> {
  const ctx = await requireMember();
  try {
    await cancelRequest(ctx, String(form.get("id") ?? ""));
    revalidatePath("/me", "layout");
    return { ok: "Cancelled. Your points are back.", n: Date.now() };
  } catch (e) {
    if (e instanceof RewardError) return { error: e.message };
    throw e;
  }
}
