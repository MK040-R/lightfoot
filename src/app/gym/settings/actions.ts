"use server";
import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth/context";
import { SetupError, saveGymProfile, type ProfileInput } from "@/lib/gym-setup/profile";
import { saveGymBrand, setGymLogo, type BrandInput } from "@/lib/gym-setup/brand";
import { saveEquipment } from "@/lib/gym-setup/equipment-save";
import type { HaveItem } from "@/lib/gym-setup/equipment";
import { saveGymWhatsapp } from "@/lib/gym-setup/whatsapp";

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

export async function saveBrandAction(input: BrandInput) {
  const ctx = await requireStaff("owner");
  const res = await saveGymBrand(ctx, input);
  if (res.ok) revalidatePath("/", "layout");
  return res;
}

export async function setLogoAction(form: FormData): Promise<{ ok: true } | { ok: false; error: string }> {
  const ctx = await requireStaff("owner");
  const file = form.get("logo");
  try {
    await setGymLogo(ctx, file instanceof File && file.size > 0 ? file : null, String(form.get("tone") ?? ""));
  } catch (e) {
    if (e instanceof SetupError) return { ok: false, error: e.message };
    throw e;
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function saveWhatsappAction(number: string) {
  const ctx = await requireStaff("owner");
  const res = await saveGymWhatsapp(ctx, number);
  if (res.ok) revalidatePath("/", "layout");
  return res;
}
