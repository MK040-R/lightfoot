"use server";
import { revalidatePath } from "next/cache";
import { requireMember } from "@/lib/auth/context";
import type { FormState } from "@/app/gym/members/actions";
import { PtError, memberBook, memberCancel } from "@/lib/pt/service";
import { showDate, dateOnly } from "@/lib/members/dates";

async function run(fn: (ctx: Awaited<ReturnType<typeof requireMember>>) => Promise<FormState>): Promise<FormState> {
  const ctx = await requireMember();
  try {
    const out = await fn(ctx);
    revalidatePath("/me", "layout");
    return { ...out, n: Date.now() };
  } catch (e) {
    if (e instanceof PtError) return { error: e.message };
    throw e;
  }
}

export async function memberBookAction(_: FormState, form: FormData): Promise<FormState> {
  return run(async (ctx) => {
    const at = new Date(String(form.get("startsAt") ?? ""));
    if (Number.isNaN(at.getTime())) return { error: "Pick a time." };
    const r = await memberBook(ctx, at);
    return { ok: `Booked: ${showDate(dateOnly(r.day))} at ${r.time}.` };
  });
}

export async function memberCancelAction(_: FormState, form: FormData): Promise<FormState> {
  return run(async (ctx) => {
    await memberCancel(ctx, String(form.get("bookingId") ?? ""));
    return { ok: "Cancelled. The session stays on your package." };
  });
}
