"use server";
import { revalidatePath } from "next/cache";
import { requireStaff, type Ctx } from "@/lib/auth/context";
import { memberScope, type Actor } from "@/lib/access";
import { MemberAccountError, setMemberPassword } from "@/lib/auth/member-accounts";
import {
  MemberActionError, addFollowUp, assignTrainer, bookTrial, closeLead, completeFollowUp, createLead, markJoined, reopenLead, updateDetails,
} from "@/lib/members/service";
import { loginText, waLink } from "@/lib/members/whatsapp";

/** State returned to forms. `n` changes on every success, so a form can reset itself. */
export type FormState = { error?: string; ok?: string; n?: number; memberId?: string; password?: string; shareLink?: string };

type StaffCtx = Ctx<Extract<Actor, { kind: "staff" }>>;

const str = (form: FormData, key: string) => String(form.get(key) ?? "").trim();

async function run(fn: (ctx: StaffCtx) => Promise<FormState>): Promise<FormState> {
  const ctx = await requireStaff();
  try {
    const out = await fn(ctx);
    revalidatePath("/gym", "layout");
    return { ...out, n: Date.now() };
  } catch (e) {
    if (e instanceof MemberActionError || e instanceof MemberAccountError) return { error: e.message };
    throw e;
  }
}

export async function addLeadAction(_: FormState, form: FormData): Promise<FormState> {
  return run(async (ctx) => {
    const m = await createLead(ctx, {
      name: str(form, "name"),
      phone: str(form, "phone"),
      source: str(form, "source") || null,
      trainerId: str(form, "trainerId") || null,
      trialStartsOn: str(form, "trialStartsOn") || null,
    });
    return { ok: `${m.name} added${m.status === "trial" ? " with a trial booked" : ""}. Follow-ups set for day 1, 3 and 7.`, memberId: m.id };
  });
}

export async function bookTrialAction(_: FormState, form: FormData): Promise<FormState> {
  return run(async (ctx) => {
    await bookTrial(ctx, str(form, "memberId"), str(form, "start"), str(form, "end") || null);
    return { ok: "Trial booked." };
  });
}

export async function closeLeadAction(_: FormState, form: FormData): Promise<FormState> {
  return run(async (ctx) => {
    await closeLead(ctx, str(form, "memberId"), str(form, "reason"));
    return { ok: "Lead closed." };
  });
}

export async function reopenLeadAction(_: FormState, form: FormData): Promise<FormState> {
  return run(async (ctx) => {
    await reopenLead(ctx, str(form, "memberId"));
    return { ok: "Lead reopened, with a follow-up tomorrow." };
  });
}

export async function markJoinedAction(_: FormState, form: FormData): Promise<FormState> {
  return run(async (ctx) => {
    await markJoined(ctx, str(form, "memberId"));
    return { ok: "Marked as a member." };
  });
}

export async function assignTrainerAction(_: FormState, form: FormData): Promise<FormState> {
  return run(async (ctx) => {
    const ids = form.getAll("memberId").map(String).filter(Boolean);
    const t = str(form, "trainerId");
    if (!t) return { error: "Pick a trainer, or No trainer." };
    const n = await assignTrainer(ctx, ids, t === "none" ? null : t);
    if (ids.length === 1) return { ok: n ? "Trainer updated." : "No change." };
    return { ok: n ? `${n} ${n === 1 ? "member" : "members"} reassigned.` : "No change." };
  });
}

export async function updateDetailsAction(_: FormState, form: FormData): Promise<FormState> {
  return run(async (ctx) => {
    await updateDetails(ctx, str(form, "memberId"), { name: str(form, "name"), phone: str(form, "phone"), source: str(form, "source") || null });
    return { ok: "Details saved." };
  });
}

export async function addFollowUpAction(_: FormState, form: FormData): Promise<FormState> {
  return run(async (ctx) => {
    await addFollowUp(ctx, str(form, "memberId"), str(form, "day"), str(form, "note") || null);
    return { ok: "Follow-up added." };
  });
}

export async function completeFollowUpAction(_: FormState, form: FormData): Promise<FormState> {
  return run(async (ctx) => {
    await completeFollowUp(ctx, str(form, "followUpId"));
    return { ok: "Done." };
  });
}

export async function resetPasswordAction(_: FormState, form: FormData): Promise<FormState> {
  return run(async (ctx) => {
    const memberId = str(form, "memberId");
    const password = str(form, "password");
    const member = await ctx.db.member.findFirst({ where: { AND: [{ id: memberId }, memberScope(ctx.actor)] }, select: { name: true, phone: true, userId: true } });
    try {
      await setMemberPassword(ctx, memberId, password);
    } catch (e) {
      if (e instanceof MemberAccountError) throw e;
      console.error("setMemberPassword failed", e); // e.g. SUPABASE_SECRET_KEY missing, or Supabase down
      return { error: "Couldn't reach the sign-in service, so the password wasn't changed. Try again in a minute." };
    }
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : undefined);
    return {
      ok: member?.userId ? "Password reset." : "Login created.",
      password,
      shareLink: member ? waLink(member.phone, loginText(member, password, ctx.gym.name, appUrl)) : undefined,
    };
  });
}
