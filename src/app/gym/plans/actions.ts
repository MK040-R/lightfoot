"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/auth/context";
import type { FormState } from "@/app/gym/members/actions";
import type { StaffCtx } from "@/lib/memberships/service";
import { PlanError, archiveTemplate, assignTemplate, copyTemplate, removeMemberPlan, saveTemplate, type Sharing } from "@/lib/plans/service";

const str = (form: FormData, key: string) => String(form.get(key) ?? "").trim();

async function run(fn: (ctx: StaffCtx) => Promise<FormState>): Promise<FormState> {
  const ctx = await requireStaff();
  try {
    const out = await fn(ctx);
    revalidatePath("/gym", "layout");
    return { ...out, n: Date.now() };
  } catch (e) {
    if (e instanceof PlanError) return { error: e.message };
    throw e;
  }
}

export type PlanFormState = FormState & { planId?: string };

/** Save from the editor. The editor sends its whole state as one JSON field. */
export async function savePlanTemplateAction(_: PlanFormState, form: FormData): Promise<PlanFormState> {
  let planId: string | undefined;
  const out = await run(async (ctx) => {
    let body: { name: string; goal: string | null; level: string; notes: string | null; content: unknown; sharing: Sharing; sharedWith: string[] };
    try {
      body = JSON.parse(str(form, "plan"));
    } catch {
      return { error: "Something went wrong reading the plan. Try again." };
    }
    const t = await saveTemplate(ctx, str(form, "id") || null, body);
    planId = t.id;
    return { ok: "Saved." };
  });
  return { ...out, planId };
}

export async function copyPlanAction(_: FormState, form: FormData): Promise<FormState> {
  let id = "";
  const out = await run(async (ctx) => {
    id = (await copyTemplate(ctx, str(form, "id"))).id;
    return {};
  });
  if (id) redirect(`/gym/plans/${id}?edit=1`);
  return out;
}

export async function archivePlanAction(_: FormState, form: FormData): Promise<FormState> {
  return run(async (ctx) => {
    const restore = str(form, "restore") === "1";
    await archiveTemplate(ctx, str(form, "id"), !restore);
    return { ok: restore ? "Restored." : "Archived. Members on it keep their copy." };
  });
}

export async function assignPlanAction(_: FormState, form: FormData): Promise<FormState> {
  return run(async (ctx) => {
    const r = await assignTemplate(ctx, str(form, "id"), form.getAll("memberId").map(String));
    if (!r.given) return { error: "None of those members could get it." };
    return { ok: `Given to ${r.given} member${r.given === 1 ? "" : "s"}. They see it under Plan in their app.${r.skipped ? ` ${r.skipped} skipped (not your members).` : ""}` };
  });
}

export async function removeMemberPlanAction(_: FormState, form: FormData): Promise<FormState> {
  return run(async (ctx) => {
    await removeMemberPlan(ctx, str(form, "memberId"));
    return { ok: "Plan removed." };
  });
}
