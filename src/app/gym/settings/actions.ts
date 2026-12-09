"use server";
import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth/context";
import { saveGymProfile, type ProfileInput } from "@/lib/gym-setup/profile";
import { saveEquipment } from "@/lib/gym-setup/equipment-save";
import type { HaveItem } from "@/lib/gym-setup/equipment";

export async function saveProfileAction(input: ProfileInput) {
  const ctx = await requireStaff("owner");
  const res = await saveGymProfile(ctx, input);
  if (res.ok) revalidatePath("/gym", "layout");
  return res;
}

export async function saveEquipmentAction(items: HaveItem[]) {
  const ctx = await requireStaff("owner");
  const res = await saveEquipment(ctx, items);
  revalidatePath("/gym/settings");
  return { ok: true as const, ...res };
}
