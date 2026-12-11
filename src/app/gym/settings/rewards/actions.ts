"use server";
import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth/context";
import type { FormState } from "@/app/gym/members/actions";
import { RewardError, addRewards, cancelRequest, handOver, saveReward, setRewardActive, type RewardInput } from "@/lib/rewards/service";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const optInt = (f: FormData, k: string) => (str(f, k) === "" ? null : Number(str(f, k)));

async function run(fn: () => Promise<string>): Promise<FormState> {
  try {
    const ok = await fn();
    revalidatePath("/gym", "layout");
    revalidatePath("/me", "layout");
    return { ok, n: Date.now() };
  } catch (e) {
    if (e instanceof RewardError) return { error: e.message };
    throw e;
  }
}

export async function saveRewardAction(_: FormState, form: FormData): Promise<FormState> {
  const ctx = await requireStaff("owner");
  return run(async () => {
    const r = await saveReward(ctx, { name: str(form, "name"), cost: Number(str(form, "cost")), description: str(form, "description"), stock: optInt(form, "stock") }, str(form, "id") || null);
    return `${r.name} saved.`;
  });
}

export async function setRewardActiveAction(_: FormState, form: FormData): Promise<FormState> {
  const ctx = await requireStaff("owner");
  const on = str(form, "active") === "1";
  return run(async () => { await setRewardActive(ctx, str(form, "id"), on); return on ? "Back on." : "Turned off."; });
}

export async function addRewardsAction(items: RewardInput[]) {
  const ctx = await requireStaff("owner");
  try {
    const n = await addRewards(ctx, items);
    revalidatePath("/gym", "layout");
    return { ok: true as const, n };
  } catch (e) {
    if (e instanceof RewardError) return { ok: false as const, error: e.message };
    throw e;
  }
}

export async function handOverAction(_: FormState, form: FormData): Promise<FormState> {
  const ctx = await requireStaff();
  return run(async () => { await handOver(ctx, str(form, "id")); return "Handed over."; });
}

export async function cancelRewardAction(_: FormState, form: FormData): Promise<FormState> {
  const ctx = await requireStaff();
  return run(async () => { await cancelRequest(ctx, str(form, "id")); return "Cancelled. Points went back."; });
}
