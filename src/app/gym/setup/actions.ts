"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/auth/context";
import { addStarters, setSetupDone, type Starter } from "@/lib/gym-setup/finish";
import { SalesError } from "@/lib/memberships/service";

export async function addStartersAction(items: Starter[]) {
  const ctx = await requireStaff("owner");
  try {
    const res = await addStarters(ctx, items);
    revalidatePath("/gym", "layout");
    return { ok: true as const, ...res };
  } catch (e) {
    if (e instanceof SalesError) return { ok: false as const, error: e.message };
    throw e;
  }
}

export async function finishSetupAction() {
  const ctx = await requireStaff("owner");
  await setSetupDone(ctx, true);
  revalidatePath("/gym", "layout");
  redirect("/gym?welcome=1");
}

/** "Hide this" on the dashboard card: the owner can still open the guide from Settings. */
export async function hideSetupCardAction() {
  const ctx = await requireStaff("owner");
  await setSetupDone(ctx, true);
  revalidatePath("/gym", "layout");
}
