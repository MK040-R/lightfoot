"use server";
import { revalidatePath } from "next/cache";
import { requireMember, requireStaff, type Ctx } from "@/lib/auth/context";
import type { Actor } from "@/lib/access";
import type { FormState } from "@/app/gym/members/actions";
import { parseRupees, rupees } from "@/lib/memberships/money";
import { receiptText } from "@/lib/memberships/receipt";
import { memberMoney } from "@/lib/memberships/queries";
import { showDate } from "@/lib/members/dates";
import { waLink } from "@/lib/members/whatsapp";
import {
  SalesError, cancelSubscription, confirmPayment, freezeMembership, markPtSession, memberReportsPayment, recordPayment,
  rejectPayment, savePackage, savePaymentAccount, savePlan, sell, setOnSale, unfreezeMembership, voidPayment,
} from "@/lib/memberships/service";

type StaffCtx = Ctx<Extract<Actor, { kind: "staff" }>>;

const str = (form: FormData, key: string) => String(form.get(key) ?? "").trim();
const int = (form: FormData, key: string) => {
  const s = str(form, key).replace(/,/g, "");
  return /^\d+$/.test(s) ? Number(s) : NaN;
};
const money = (form: FormData, key: string, what: string) => {
  const p = parseRupees(str(form, key));
  if (p == null) throw new SalesError(`Enter ${what} in rupees, e.g. 4500.`);
  return p;
};
const optMoney = (form: FormData, key: string) => (str(form, key) ? parseRupees(str(form, key)) ?? NaN : null);

/** WhatsApp receipt link for money just received from a member. */
async function receiptLink(ctx: StaffCtx, memberId: string, amountPaise: number, method: string, what?: string | null) {
  const m = await ctx.db.member.findFirst({ where: { id: memberId }, select: { name: true, phone: true } });
  if (!m || amountPaise <= 0) return undefined;
  const { summary } = await memberMoney(ctx, memberId);
  const until = summary.coveredUntil ? showDate(new Date(summary.coveredUntil + "T00:00:00Z")) : null;
  return waLink(m.phone, receiptText({ name: m.name, gymName: ctx.gym.name, amountPaise, method, duePaise: summary.duePaise, what, until }));
}

async function run(fn: (ctx: StaffCtx) => Promise<FormState>): Promise<FormState> {
  const ctx = await requireStaff();
  try {
    const out = await fn(ctx);
    revalidatePath("/gym", "layout");
    return { ...out, n: Date.now() };
  } catch (e) {
    if (e instanceof SalesError) return { error: e.message };
    throw e;
  }
}

// ─── Setup ───

export async function savePlanAction(_: FormState, form: FormData): Promise<FormState> {
  return run(async (ctx) => {
    const freeze = str(form, "maxFreezeDays");
    const p = await savePlan(ctx, {
      name: str(form, "name"),
      durationDays: int(form, "durationDays"),
      pricePaise: money(form, "price", "the price"),
      description: str(form, "description") || null,
      maxFreezeDays: freeze === "" ? null : int(form, "maxFreezeDays"),
    }, str(form, "id") || null);
    return { ok: `${p.name} saved.` };
  });
}

export async function savePackageAction(_: FormState, form: FormData): Promise<FormState> {
  return run(async (ctx) => {
    const p = await savePackage(ctx, {
      name: str(form, "name"),
      sessions: int(form, "sessions"),
      validDays: int(form, "validDays"),
      pricePaise: money(form, "price", "the price"),
      description: str(form, "description") || null,
    }, str(form, "id") || null);
    return { ok: `${p.name} saved.` };
  });
}

export async function setOnSaleAction(_: FormState, form: FormData): Promise<FormState> {
  return run(async (ctx) => {
    const on = str(form, "active") === "1";
    await setOnSale(ctx, str(form, "kind") === "package" ? "package" : "plan", str(form, "id"), on);
    return { ok: on ? "Back on sale." : "Taken off sale." };
  });
}

export async function savePaymentAccountAction(_: FormState, form: FormData): Promise<FormState> {
  return run(async (ctx) => {
    const a = await savePaymentAccount(ctx, { upiId: str(form, "upiId") || null, upiName: str(form, "upiName") || null });
    return { ok: a.upiId ? "Saved. Members now see your UPI QR with the amount filled in." : "Saved. No UPI ID, so members won't see a QR." };
  });
}

// ─── Sell ───

export async function sellAction(_: FormState, form: FormData): Promise<FormState> {
  return run(async (ctx) => {
    const memberId = str(form, "memberId");
    const amount = optMoney(form, "paidNow");
    if (Number.isNaN(amount)) throw new SalesError("Enter the amount paid now in rupees, or leave it blank.");
    const planPrice = optMoney(form, "planPrice");
    const packPrice = optMoney(form, "packagePrice");
    if (Number.isNaN(planPrice) || Number.isNaN(packPrice)) throw new SalesError("Enter prices in rupees, e.g. 4500.");
    const r = await sell(ctx, memberId, {
      planId: str(form, "planId") || null,
      planPricePaise: planPrice,
      packageId: str(form, "packageId") || null,
      packagePricePaise: packPrice,
      ptTrainerId: str(form, "ptTrainerId") || null,
      startsOn: str(form, "startsOn") || null,
      ptStartsOn: str(form, "ptStartsOn") || null,
      payment: amount ? { amountPaise: amount, method: str(form, "method"), reference: str(form, "reference") || null } : null,
      note: str(form, "note") || null,
    });
    const due = r.totalPaise - r.paidPaise;
    const shareLink = r.paidPaise ? await receiptLink(ctx, memberId, r.paidPaise, str(form, "method")) : undefined;
    const lead = r.joined ? "Welcome aboard. " : "";
    return {
      ok: `${lead}${r.paidPaise ? `${rupees(r.paidPaise)} received` : "Nothing paid yet"}${due > 0 ? `, ${rupees(due)} due` : r.paidPaise ? ", fully paid" : ""}.`,
      memberId,
      shareLink,
    };
  });
}

export async function recordPaymentAction(_: FormState, form: FormData): Promise<FormState> {
  return run(async (ctx) => {
    const memberId = str(form, "memberId");
    const amountPaise = money(form, "amount", "the amount");
    const r = await recordPayment(ctx, memberId, {
      amountPaise,
      method: str(form, "method"),
      reference: str(form, "reference") || null,
      paidOn: str(form, "paidOn") || null,
      subscriptionId: str(form, "subscriptionId") || null,
    });
    const shareLink = await receiptLink(ctx, memberId, amountPaise, str(form, "method"));
    return { ok: r.duePaise > 0 ? `Recorded. ${rupees(r.duePaise)} still due.` : "Recorded. Nothing due now.", shareLink };
  });
}

export async function confirmPaymentAction(_: FormState, form: FormData): Promise<FormState> {
  return run(async (ctx) => {
    await confirmPayment(ctx, str(form, "paymentId"));
    return { ok: "Confirmed." };
  });
}

export async function rejectPaymentAction(_: FormState, form: FormData): Promise<FormState> {
  return run(async (ctx) => {
    await rejectPayment(ctx, str(form, "paymentId"), str(form, "reason") || "Not received");
    return { ok: "Marked as not received." };
  });
}

export async function voidPaymentAction(_: FormState, form: FormData): Promise<FormState> {
  return run(async (ctx) => {
    await voidPayment(ctx, str(form, "paymentId"), str(form, "reason"));
    return { ok: "Payment undone. The amount is owed again." };
  });
}

export async function cancelSubscriptionAction(_: FormState, form: FormData): Promise<FormState> {
  return run(async (ctx) => {
    await cancelSubscription(ctx, str(form, "subscriptionId"), str(form, "reason"));
    return { ok: "Cancelled." };
  });
}

export async function freezeAction(_: FormState, form: FormData): Promise<FormState> {
  return run(async (ctx) => {
    const p = await freezeMembership(ctx, str(form, "subscriptionId"), str(form, "from"), str(form, "until"), str(form, "reason") || null);
    return { ok: `Frozen for ${p.days} ${p.days === 1 ? "day" : "days"}. The membership now ends on ${p.newEnd}.` };
  });
}

export async function unfreezeAction(_: FormState, form: FormData): Promise<FormState> {
  return run(async (ctx) => {
    const p = await unfreezeMembership(ctx, str(form, "subscriptionId"));
    return { ok: `Unfrozen. ${p.returnedDays} unused ${p.returnedDays === 1 ? "day" : "days"} taken off; it now ends on ${p.newEnd}.` };
  });
}

export async function ptSessionAction(_: FormState, form: FormData): Promise<FormState> {
  return run(async (ctx) => {
    const r = await markPtSession(ctx, str(form, "subscriptionId"), str(form, "delta") === "-1" ? -1 : 1);
    return { ok: `${r.used} of ${r.total} sessions used.` };
  });
}

// ─── Member side ───

export async function memberPaidAction(_: FormState, form: FormData): Promise<FormState> {
  const ctx = await requireMember();
  try {
    const amount = parseRupees(str(form, "amount"));
    if (amount == null) return { error: "Enter the amount you paid, in rupees." };
    await memberReportsPayment(ctx, { amountPaise: amount, reference: str(form, "reference") });
    revalidatePath("/me", "layout");
    return { ok: "Thanks. The gym will confirm it once they see the money, usually the same day.", n: Date.now() };
  } catch (e) {
    if (e instanceof SalesError) return { error: e.message };
    throw e;
  }
}
