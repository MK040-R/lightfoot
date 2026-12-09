"use server";
import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth/context";
import { TrainerError, addTrainer, importTrainers, resetTrainerPassword, setTrainerActive, updateTrainerProfile, type TrainerImportRow } from "@/lib/gym-setup/trainers";

export type TrainerFormInput = { name: string; email: string; password: string; bio: string; specialities: string; ptPrice: string };

export async function addTrainerAction(input: TrainerFormInput) {
  const ctx = await requireStaff("owner");
  const res = await addTrainer(ctx, input);
  if (res.ok) revalidatePath("/gym", "layout");
  return res;
}

export async function updateTrainerAction(staffId: string, input: Omit<TrainerFormInput, "email" | "password">) {
  const ctx = await requireStaff("owner");
  const res = await updateTrainerProfile(ctx, staffId, input);
  if (res.ok) revalidatePath("/gym/trainers", "layout");
  return res;
}

export async function resetTrainerPasswordAction(staffId: string, password: string) {
  const ctx = await requireStaff("owner");
  return resetTrainerPassword(ctx, staffId, password);
}

export async function setTrainerActiveAction(staffId: string, active: boolean) {
  const ctx = await requireStaff("owner");
  const res = await setTrainerActive(ctx, staffId, active);
  revalidatePath("/gym", "layout");
  return res;
}

export async function importTrainersAction(rows: TrainerImportRow[]) {
  const ctx = await requireStaff("owner");
  try {
    const results = await importTrainers(ctx, rows.slice(0, 50));
    revalidatePath("/gym", "layout");
    return { ok: true as const, results };
  } catch (e) {
    if (e instanceof TrainerError) return { ok: false as const, error: e.message };
    throw e;
  }
}
