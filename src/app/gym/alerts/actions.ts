"use server";
import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth/context";
import { AlertActionError, dismissAlert, markAlertDone, reopenAlert, saveTemplate, snoozeAlert } from "@/lib/alerts/service";
import { MemberActionError, type StaffCtx } from "@/lib/members/service";
import type { FormState } from "@/app/gym/members/actions";

const str = (form: FormData, key: string) => String(form.get(key) ?? "").trim();

async function run(fn: (ctx: StaffCtx) => Promise<FormState>): Promise<FormState> {
  const ctx = await requireStaff();
  try {
    const out = await fn(ctx);
    revalidatePath("/gym", "layout");
    return { ...out, n: Date.now() };
  } catch (e) {
    if (e instanceof AlertActionError || e instanceof MemberActionError) return { error: e.message };
    throw e;
  }
}

export async function alertDoneAction(_: FormState, form: FormData): Promise<FormState> {
  return run(async (ctx) => (await markAlertDone(ctx, str(form, "alertId")), { ok: "Done." }));
}

export async function alertSnoozeAction(_: FormState, form: FormData): Promise<FormState> {
  return run(async (ctx) => (await snoozeAlert(ctx, str(form, "alertId"), Number(str(form, "days"))), { ok: "Snoozed." }));
}

export async function alertDismissAction(_: FormState, form: FormData): Promise<FormState> {
  return run(async (ctx) => (await dismissAlert(ctx, str(form, "alertId")), { ok: "Dismissed." }));
}

export async function alertReopenAction(_: FormState, form: FormData): Promise<FormState> {
  return run(async (ctx) => (await reopenAlert(ctx, str(form, "alertId")), { ok: "Back in the inbox." }));
}

export async function saveTemplateAction(_: FormState, form: FormData): Promise<FormState> {
  return run(async (ctx) => {
    await saveTemplate(ctx, str(form, "kind"), String(form.get("body") ?? ""));
    return { ok: str(form, "body") ? "Saved. New messages use this text." : "Reset to the default text." };
  });
}
