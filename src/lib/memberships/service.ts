import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { can, memberScope, type Actor } from "@/lib/access";
import type { GymDb } from "@/lib/db/scoped";
import { recordEvent } from "@/lib/events";
import { addDays, dateOnly, dayOf, indiaDay, isDay } from "@/lib/members/dates";
import { LEAD_KINDS, TRIAL_KINDS } from "@/lib/members/lifecycle";
import { UPI_ID, type Method } from "@/lib/payments/collect";
import {
  allocate, dueFor, endFor, impliedStatus, kindOf, planFreeze, planUnfreeze, renewalStart, stateOn,
  type MemberStatus, type SubRow,
} from "./state";

/**
 * Memberships, PT packages and payments: everything the Sales screen, the join-and-pay flow and
 * the member's Pay card change. Each function checks who may do it (lib/access), works through
 * the gym-scoped client, and writes one event per change (design rules 1, 3 and 8).
 */
export class SalesError extends Error {}

type StaffActor = Extract<Actor, { kind: "staff" }>;
type MemberActor = Extract<Actor, { kind: "member" }>;
export type StaffCtx = { actor: StaffActor; db: GymDb };
export type MemberCtx = { actor: MemberActor; db: GymDb };

const METHODS: readonly Method[] = ["cash", "upi", "card", "bank"];
const NOT_FOUND = "Member not found, or not assigned to you.";
const MAX_FUTURE_START_DAYS = 90;
const MAX_BACKDATE_DAYS = 60;

function need(ctx: { actor: Actor }, p: Parameters<typeof can>[1], msg = "Not allowed.") {
  if (!can(ctx.actor, p)) throw new SalesError(msg);
}

function ev(ctx: StaffCtx | MemberCtx, type: string, subjectId: string, data: Record<string, string | number | boolean | null> = {}, subjectType = "member") {
  return recordEvent(ctx.db, ctx.actor.gymId, { type, subjectType, subjectId, actorId: ctx.actor.userId, data });
}

async function visibleMember(ctx: StaffCtx, memberId: string) {
  const m = await ctx.db.member.findFirst({ where: { AND: [{ id: memberId }, memberScope(ctx.actor)] } });
  if (!m) throw new SalesError(NOT_FOUND);
  return m;
}

function cleanText(s: string | null | undefined, max = 200): string | null {
  const t = String(s ?? "").trim().replace(/\s+/g, " ");
  return t ? t.slice(0, max) : null;
}

const subSelect = {
  id: true, planId: true, packageId: true, startsOn: true, endsOn: true, status: true, pricePaise: true,
  sessionsTotal: true, sessionsUsed: true, frozenFrom: true, frozenUntil: true, frozenDays: true,
} as const;

function memberSubs(db: GymDb, memberId: string): Promise<SubRow[]> {
  return db.subscription.findMany({ where: { memberId }, select: subSelect, orderBy: { startsOn: "asc" } });
}

async function memberDues(db: GymDb, memberId: string) {
  const [subs, payments] = await Promise.all([
    memberSubs(db, memberId),
    db.payment.findMany({ where: { memberId }, select: { subscriptionId: true, amountPaise: true, status: true } }),
  ]);
  return subs.map((s) => ({ subId: s.id, duePaise: dueFor(s, payments) })).filter((d) => d.duePaise > 0);
}

/** Move the member's status to what their memberships imply today (see impliedStatus). */
export async function syncMemberStatus(db: GymDb, memberId: string, today: string, renewedNow = false) {
  const m = await db.member.findFirst({ where: { id: memberId }, select: { status: true, pausedUntil: true } });
  if (!m) return null;
  const subs = await memberSubs(db, memberId);
  const next = impliedStatus(m.status as MemberStatus, subs, today, renewedNow);
  const frozen = subs.find((s) => kindOf(s) === "membership" && stateOn(s, today) === "frozen");
  const pausedUntil = frozen?.frozenUntil ?? null;
  const pausedChanged = (m.pausedUntil ? dayOf(m.pausedUntil) : null) !== (pausedUntil ? dayOf(pausedUntil) : null);
  if (next === m.status && !pausedChanged) return m.status;
  await db.member.update({ where: { id: memberId }, data: { status: next, pausedUntil } });
  return next;
}

// ─────────────── Setup (owner) ───────────────

export type PlanInput = { name: string; durationDays: number; pricePaise: number; description?: string | null; maxFreezeDays?: number | null };
export type PackageInput = { name: string; sessions: number; validDays: number; pricePaise: number; description?: string | null };

function checkPlan(i: PlanInput) {
  const name = cleanText(i.name, 60);
  if (!name || name.length < 2) throw new SalesError("Give the plan a name, e.g. 3 months.");
  if (!Number.isInteger(i.durationDays) || i.durationDays < 1 || i.durationDays > 1100) throw new SalesError("Length must be 1 to 1,100 days.");
  if (!Number.isInteger(i.pricePaise) || i.pricePaise < 0) throw new SalesError("Enter a price.");
  const maxFreezeDays = i.maxFreezeDays == null ? null : i.maxFreezeDays;
  if (maxFreezeDays != null && (!Number.isInteger(maxFreezeDays) || maxFreezeDays < 0 || maxFreezeDays > 365)) throw new SalesError("Freeze days must be 0 to 365, or blank for no limit.");
  return { name, durationDays: i.durationDays, pricePaise: i.pricePaise, description: cleanText(i.description), maxFreezeDays };
}

function checkPackage(i: PackageInput) {
  const name = cleanText(i.name, 60);
  if (!name || name.length < 2) throw new SalesError("Give the package a name, e.g. 12 sessions.");
  if (!Number.isInteger(i.sessions) || i.sessions < 1 || i.sessions > 500) throw new SalesError("Sessions must be 1 to 500.");
  if (!Number.isInteger(i.validDays) || i.validDays < 1 || i.validDays > 1100) throw new SalesError("Valid for must be 1 to 1,100 days.");
  if (!Number.isInteger(i.pricePaise) || i.pricePaise < 0) throw new SalesError("Enter a price.");
  return { name, sessions: i.sessions, validDays: i.validDays, pricePaise: i.pricePaise, description: cleanText(i.description) };
}

export async function savePlan(ctx: StaffCtx, input: PlanInput, id?: string | null) {
  need(ctx, "sales.setup", "Only the owner sets plans and prices.");
  const data = checkPlan(input);
  if (id) {
    const existing = await ctx.db.membershipPlan.findFirst({ where: { id } });
    if (!existing) throw new SalesError("Plan not found.");
    const p = await ctx.db.membershipPlan.update({ where: { id }, data });
    await ev(ctx, "plan.updated", p.id, { name: p.name, pricePaise: p.pricePaise }, "membership_plan");
    return p;
  }
  const p = await ctx.db.membershipPlan.create({ data: { ...data, gymId: ctx.actor.gymId } });
  await ev(ctx, "plan.created", p.id, { name: p.name, pricePaise: p.pricePaise }, "membership_plan");
  return p;
}

export async function savePackage(ctx: StaffCtx, input: PackageInput, id?: string | null) {
  need(ctx, "sales.setup", "Only the owner sets PT packages and prices.");
  const data = checkPackage(input);
  if (id) {
    const existing = await ctx.db.ptPackage.findFirst({ where: { id } });
    if (!existing) throw new SalesError("Package not found.");
    const p = await ctx.db.ptPackage.update({ where: { id }, data });
    await ev(ctx, "pt_package.updated", p.id, { name: p.name, pricePaise: p.pricePaise }, "pt_package");
    return p;
  }
  const p = await ctx.db.ptPackage.create({ data: { ...data, gymId: ctx.actor.gymId } });
  await ev(ctx, "pt_package.created", p.id, { name: p.name, pricePaise: p.pricePaise }, "pt_package");
  return p;
}

/** Hide a plan or package from sale (members who bought it keep it). Showing it again works too. */
export async function setOnSale(ctx: StaffCtx, kind: "plan" | "package", id: string, active: boolean) {
  need(ctx, "sales.setup", "Only the owner changes what is on sale.");
  if (kind === "plan") {
    const r = await ctx.db.membershipPlan.updateMany({ where: { id }, data: { active } });
    if (!r.count) throw new SalesError("Plan not found.");
  } else {
    const r = await ctx.db.ptPackage.updateMany({ where: { id }, data: { active } });
    if (!r.count) throw new SalesError("Package not found.");
  }
  await ev(ctx, active ? `${kind === "plan" ? "plan" : "pt_package"}.on_sale` : `${kind === "plan" ? "plan" : "pt_package"}.off_sale`, id, {}, kind === "plan" ? "membership_plan" : "pt_package");
}

export async function savePaymentAccount(ctx: StaffCtx, input: { upiId?: string | null; upiName?: string | null }) {
  need(ctx, "sales.setup", "Only the owner sets where money goes.");
  const upiId = cleanText(input.upiId, 100)?.replace(/\s/g, "").toLowerCase() ?? null;
  if (upiId && !UPI_ID.test(upiId)) throw new SalesError("That doesn't look like a UPI ID. It looks like name@bank, e.g. ironrepublic@okhdfcbank.");
  const upiName = cleanText(input.upiName, 60);
  const row = await ctx.db.paymentAccount.upsert({
    where: { gymId: ctx.actor.gymId },
    create: { gymId: ctx.actor.gymId, upiId, upiName },
    update: { upiId, upiName },
  });
  await ev(ctx, "payments.account_updated", ctx.actor.gymId, { upi: !!upiId }, "gym");
  return row;
}

// ─────────────── Sell: join, renew, add PT ───────────────

export type SellInput = {
  planId?: string | null;
  planPricePaise?: number | null; // override (discount); defaults to the plan's price
  packageId?: string | null;
  packagePricePaise?: number | null;
  ptTrainerId?: string | null; // defaults to the member's trainer
  startsOn?: string | null; // membership start; defaults to renewalStart()
  ptStartsOn?: string | null; // defaults to today, or the membership start if that is later
  payment?: { amountPaise: number; method: string; reference?: string | null } | null;
  note?: string | null;
};

export type SellResult = { subscriptionIds: string[]; paymentIds: string[]; totalPaise: number; paidPaise: number; joined: boolean };

/**
 * One sale: a membership, a PT package, or both, with an optional payment now (full, part, or
 * nothing, which leaves it as dues). A lead (enquiry or trial) becomes a member: open lead and
 * trial follow-ups are cleared and `member.joined` is written. Renewals start the day after the
 * latest membership ends.
 */
export async function sell(ctx: StaffCtx, memberId: string, input: SellInput, now = new Date()): Promise<SellResult> {
  need(ctx, "sales.sell");
  const m = await visibleMember(ctx, memberId);
  if (m.status === "closed") throw new SalesError("This lead is closed. Reopen it first.");
  if (!input.planId && !input.packageId) throw new SalesError("Pick a membership plan, a PT package, or both.");
  const today = indiaDay(now);
  const subs = await memberSubs(ctx.db, m.id);
  const isLead = m.status === "enquiry" || m.status === "trial";

  const plan = input.planId ? await ctx.db.membershipPlan.findFirst({ where: { id: input.planId } }) : null;
  if (input.planId && (!plan || !plan.active)) throw new SalesError("That plan isn't on sale.");
  const pack = input.packageId ? await ctx.db.ptPackage.findFirst({ where: { id: input.packageId } }) : null;
  if (input.packageId && (!pack || !pack.active)) throw new SalesError("That PT package isn't on sale.");

  const checkStart = (day: string, what: string) => {
    if (!isDay(day)) throw new SalesError(`Pick the ${what} start date.`);
    if (day < addDays(today, -MAX_BACKDATE_DAYS)) throw new SalesError(`The ${what} can start at most ${MAX_BACKDATE_DAYS} days ago.`);
    if (day > addDays(today, MAX_FUTURE_START_DAYS)) throw new SalesError(`The ${what} can start at most ${MAX_FUTURE_START_DAYS} days from today.`);
    return day;
  };
  const price = (override: number | null | undefined, list: number) => {
    if (override == null) return list;
    if (!Number.isInteger(override) || override < 0) throw new SalesError("Enter a price of ₹0 or more.");
    return override;
  };

  let ptTrainer: { id: string; name: string } | null = null;
  if (pack) {
    const want = input.ptTrainerId || m.trainerId;
    if (!want) throw new SalesError("Pick the trainer for the PT sessions.");
    ptTrainer = await ctx.db.staff.findFirst({ where: { id: want, role: "trainer", active: true }, select: { id: true, name: true } });
    if (!ptTrainer) throw new SalesError("Pick an active trainer for the PT sessions.");
  }

  const startsOn = plan ? checkStart(input.startsOn || renewalStart(subs, today), "membership") : null;
  if (plan && startsOn) {
    const clash = subs.find((s) => s.status !== "cancelled" && kindOf(s) === "membership" && dayOf(s.startsOn) <= endFor(startsOn, plan.durationDays) && dayOf(s.endsOn) >= startsOn);
    if (clash) throw new SalesError(`This overlaps a membership that runs to ${dayOf(clash.endsOn)}. Start it the day after (${addDays(dayOf(clash.endsOn), 1)}).`);
  }
  const ptStart = pack ? checkStart(input.ptStartsOn || (startsOn && startsOn > today ? startsOn : today), "PT package") : null;
  const planPrice = plan ? price(input.planPricePaise, plan.pricePaise) : 0;
  const packPrice = pack ? price(input.packagePricePaise, pack.pricePaise) : 0;
  const total = planPrice + packPrice;

  const pay = input.payment && input.payment.amountPaise > 0 ? input.payment : null;
  if (pay) {
    if (!METHODS.includes(pay.method as Method)) throw new SalesError("Pick how they paid.");
    if (!Number.isInteger(pay.amountPaise)) throw new SalesError("Enter the amount paid.");
    if (pay.amountPaise > total) throw new SalesError("They're paying more than the total. Check the amount.");
  }
  const note = cleanText(input.note);
  const renewalOf = plan ? (subs.filter((s) => s.status !== "cancelled" && kindOf(s) === "membership").at(-1)?.id ?? null) : null;

  const created: string[] = [];
  const dues: { subId: string; duePaise: number }[] = [];
  if (plan && startsOn) {
    const s = await ctx.db.subscription.create({
      data: {
        gymId: ctx.actor.gymId, memberId: m.id, planId: plan.id, startsOn: dateOnly(startsOn), endsOn: dateOnly(endFor(startsOn, plan.durationDays)),
        pricePaise: planPrice, renewalOf, note, createdBy: ctx.actor.userId,
      },
    });
    created.push(s.id);
    dues.push({ subId: s.id, duePaise: planPrice });
    await ev(ctx, isLead ? "membership.sold" : "membership.renewed", m.id, {
      plan: plan.name, from: startsOn, to: dayOf(s.endsOn), pricePaise: planPrice, discountPaise: Math.max(0, plan.pricePaise - planPrice), subscriptionId: s.id,
    });
  }
  if (pack && ptStart && ptTrainer) {
    const s = await ctx.db.subscription.create({
      data: {
        gymId: ctx.actor.gymId, memberId: m.id, packageId: pack.id, trainerId: ptTrainer.id, startsOn: dateOnly(ptStart),
        endsOn: dateOnly(endFor(ptStart, pack.validDays)), sessionsTotal: pack.sessions, pricePaise: packPrice, note, createdBy: ctx.actor.userId,
      },
    });
    created.push(s.id);
    dues.push({ subId: s.id, duePaise: packPrice });
    await ev(ctx, "pt.sold", m.id, {
      package: pack.name, sessions: pack.sessions, trainer: ptTrainer.name, from: ptStart, to: dayOf(s.endsOn), pricePaise: packPrice,
      discountPaise: Math.max(0, pack.pricePaise - packPrice), subscriptionId: s.id,
    });
  }

  const paymentIds: string[] = [];
  if (pay) {
    for (const part of allocate(pay.amountPaise, dues) ?? []) {
      const p = await ctx.db.payment.create({
        data: {
          gymId: ctx.actor.gymId, memberId: m.id, subscriptionId: part.subId, amountPaise: part.amountPaise, method: pay.method,
          reference: cleanText(pay.reference, 80), recordedBy: ctx.actor.userId, paidAt: now,
        },
      });
      paymentIds.push(p.id);
    }
    await ev(ctx, "payment.recorded", m.id, { amountPaise: pay.amountPaise, method: pay.method, duePaise: total - pay.amountPaise });
  }

  // Member record: a lead joins; the track follows what they bought; PT trainer is assigned if none.
  const data: Prisma.MemberUpdateInput = {};
  if (pack) data.track = "pt";
  else if (plan && !m.track) data.track = "plan";
  if (ptTrainer && !m.trainerId) data.trainer = { connect: { id: ptTrainer.id } };
  if (isLead) {
    await ctx.db.followUp.deleteMany({ where: { memberId: m.id, doneAt: null, kind: { in: [...LEAD_KINDS, ...TRIAL_KINDS] } } });
    data.status = "active";
    data.closedReason = null;
  }
  if (Object.keys(data).length) await ctx.db.member.update({ where: { id: m.id }, data });
  if (isLead) await ev(ctx, "member.joined", m.id, { was: m.status, track: pack ? "pt" : "plan" });
  if (ptTrainer && !m.trainerId) await ev(ctx, "member.trainer_changed", m.id, { from: null, to: ptTrainer.id, toName: ptTrainer.name });
  if (!isLead && plan) await syncMemberStatus(ctx.db, m.id, today, true);

  return { subscriptionIds: created, paymentIds, totalPaise: total, paidPaise: pay?.amountPaise ?? 0, joined: isLead };
}

// ─────────────── Payments ───────────────

export type PaymentInput = { amountPaise: number; method: string; reference?: string | null; paidOn?: string | null; subscriptionId?: string | null; note?: string | null };

/** Record money received against what the member owes, oldest dues first (or one subscription). */
export async function recordPayment(ctx: StaffCtx, memberId: string, input: PaymentInput, now = new Date()) {
  need(ctx, "sales.sell");
  const m = await visibleMember(ctx, memberId);
  if (!Number.isInteger(input.amountPaise) || input.amountPaise <= 0) throw new SalesError("Enter the amount received.");
  if (!METHODS.includes(input.method as Method)) throw new SalesError("Pick how they paid.");
  const today = indiaDay(now);
  const paidOn = input.paidOn || today;
  if (!isDay(paidOn) || paidOn > today) throw new SalesError("The payment date can't be in the future.");
  if (paidOn < addDays(today, -MAX_BACKDATE_DAYS)) throw new SalesError(`Payments can be dated at most ${MAX_BACKDATE_DAYS} days back.`);
  let dues = await memberDues(ctx.db, m.id);
  if (input.subscriptionId) dues = dues.filter((d) => d.subId === input.subscriptionId);
  if (!dues.length) throw new SalesError("Nothing is owed. To take money for something new, sell a plan or PT package first.");
  const parts = allocate(input.amountPaise, dues);
  if (!parts) throw new SalesError(`That's more than they owe (${dues.reduce((a, d) => a + d.duePaise, 0) / 100} rupees).`);
  const paidAt = paidOn === today ? now : new Date(`${paidOn}T12:00:00+05:30`);
  const ids: string[] = [];
  for (const part of parts) {
    const p = await ctx.db.payment.create({
      data: {
        gymId: ctx.actor.gymId, memberId: m.id, subscriptionId: part.subId, amountPaise: part.amountPaise, method: input.method,
        reference: cleanText(input.reference, 80), note: cleanText(input.note), recordedBy: ctx.actor.userId, paidAt,
      },
    });
    ids.push(p.id);
  }
  const left = dues.reduce((a, d) => a + d.duePaise, 0) - input.amountPaise;
  await ev(ctx, "payment.recorded", m.id, { amountPaise: input.amountPaise, method: input.method, duePaise: left });
  return { paymentIds: ids, duePaise: left };
}

async function findPayment(ctx: StaffCtx, paymentId: string) {
  const p = await ctx.db.payment.findFirst({ where: { id: paymentId, member: memberScope(ctx.actor) } });
  if (!p) throw new SalesError("Payment not found.");
  return p;
}

/**
 * One payment split over several subscriptions is stored as one row per subscription, all with the
 * same member, time, method and reference. Confirming, rejecting or undoing acts on the whole group.
 */
function siblings(ctx: StaffCtx, p: { memberId: string; paidAt: Date; method: string; reference: string | null; status: string }) {
  return ctx.db.payment.findMany({ where: { memberId: p.memberId, paidAt: p.paidAt, method: p.method, reference: p.reference, status: p.status } });
}

/** Staff confirm a member's "I've paid" after checking it arrived in the gym's account. */
export async function confirmPayment(ctx: StaffCtx, paymentId: string, now = new Date()) {
  need(ctx, "sales.sell");
  const p = await findPayment(ctx, paymentId);
  if (p.status === "paid") return p;
  if (p.status !== "pending") throw new SalesError("Only a payment waiting for a check can be confirmed.");
  const group = await siblings(ctx, p);
  const dues = await memberDues(ctx.db, p.memberId);
  for (const g of group) {
    const due = dues.find((d) => d.subId === g.subscriptionId)?.duePaise ?? 0;
    if (g.subscriptionId && g.amountPaise > due) throw new SalesError("This is more than is owed now (someone may have recorded it already). Reject it instead.");
  }
  await ctx.db.payment.updateMany({ where: { id: { in: group.map((g) => g.id) } }, data: { status: "paid", recordedBy: ctx.actor.userId, paidAt: now } });
  const amount = group.reduce((a, g) => a + g.amountPaise, 0);
  await ev(ctx, "payment.confirmed", p.memberId, { amountPaise: amount, reference: p.reference });
  return { ...p, status: "paid", amountPaise: amount };
}

/** Staff couldn't find the member's payment: it stops counting as waiting. */
export async function rejectPayment(ctx: StaffCtx, paymentId: string, reason: string, now = new Date()) {
  need(ctx, "sales.sell");
  const p = await findPayment(ctx, paymentId);
  if (p.status !== "pending") throw new SalesError("Only a payment waiting for a check can be rejected.");
  const why = cleanText(reason) ?? "Not received";
  const group = await siblings(ctx, p);
  await ctx.db.payment.updateMany({ where: { id: { in: group.map((g) => g.id) } }, data: { status: "failed", voidReason: why, voidedAt: now, voidedBy: ctx.actor.userId } });
  await ev(ctx, "payment.rejected", p.memberId, { amountPaise: group.reduce((a, g) => a + g.amountPaise, 0), reason: why });
}

/** Owner undoes a payment recorded by mistake. The amount becomes owed again. */
export async function voidPayment(ctx: StaffCtx, paymentId: string, reason: string, now = new Date()) {
  need(ctx, "sales.correct", "Only the owner can undo a payment.");
  const p = await findPayment(ctx, paymentId);
  if (p.status !== "paid") throw new SalesError("Only a paid payment can be undone.");
  if (p.provider !== "manual") throw new SalesError("Online payments are refunded through the payment provider.");
  const why = cleanText(reason);
  if (!why) throw new SalesError("Say why, e.g. entered twice.");
  const group = await siblings(ctx, p);
  await ctx.db.payment.updateMany({ where: { id: { in: group.map((g) => g.id) } }, data: { status: "void", voidReason: why, voidedAt: now, voidedBy: ctx.actor.userId } });
  await ev(ctx, "payment.voided", p.memberId, { amountPaise: group.reduce((a, g) => a + g.amountPaise, 0), reason: why });
}

/** Owner cancels a membership or PT package sold by mistake. Undo its payments first. */
export async function cancelSubscription(ctx: StaffCtx, subscriptionId: string, reason: string, now = new Date()) {
  need(ctx, "sales.correct", "Only the owner can cancel a membership.");
  const s = await ctx.db.subscription.findFirst({ where: { id: subscriptionId, member: memberScope(ctx.actor) }, include: { plan: true, package: true } });
  if (!s) throw new SalesError("Not found.");
  if (s.status === "cancelled") return s;
  const paid = await ctx.db.payment.count({ where: { subscriptionId: s.id, status: { in: ["paid", "pending"] } } });
  if (paid) throw new SalesError("It has payments. Undo them first (or reject the waiting one), then cancel.");
  const why = cleanText(reason);
  if (!why) throw new SalesError("Say why, e.g. sold by mistake.");
  const updated = await ctx.db.subscription.update({ where: { id: s.id }, data: { status: "cancelled", note: why } });
  await ev(ctx, "subscription.cancelled", s.memberId, { what: s.plan?.name ?? s.package?.name ?? "Membership", reason: why });
  await syncMemberStatus(ctx.db, s.memberId, indiaDay(now));
  return updated;
}

// ─────────────── Freeze ───────────────

export async function freezeMembership(ctx: StaffCtx, subscriptionId: string, from: string, until: string, reason?: string | null, now = new Date()) {
  need(ctx, "memberships.freeze", "Only the owner can freeze a membership.");
  const s = await ctx.db.subscription.findFirst({ where: { id: subscriptionId, member: memberScope(ctx.actor) }, include: { plan: true } });
  if (!s) throw new SalesError("Membership not found.");
  if (kindOf(s) !== "membership") throw new SalesError("PT packages can't be frozen; move the sessions instead.");
  if (!isDay(from) || !isDay(until)) throw new SalesError("Pick the freeze dates.");
  const today = indiaDay(now);
  const plan = planFreeze(s, from, until, today, s.plan?.maxFreezeDays ?? null);
  if (typeof plan === "string") throw new SalesError(plan);
  // Later memberships (renewals already bought) move by the same days, so nothing overlaps.
  const later = await ctx.db.subscription.findMany({ where: { memberId: s.memberId, status: { not: "cancelled" }, startsOn: { gt: s.endsOn }, packageId: null } });
  await ctx.db.subscription.update({
    where: { id: s.id },
    data: { frozenFrom: dateOnly(plan.from), frozenUntil: dateOnly(plan.until), frozenDays: s.frozenDays + plan.days, endsOn: dateOnly(plan.newEnd) },
  });
  for (const l of later) {
    await ctx.db.subscription.update({ where: { id: l.id }, data: { startsOn: dateOnly(addDays(dayOf(l.startsOn), plan.days)), endsOn: dateOnly(addDays(dayOf(l.endsOn), plan.days)) } });
  }
  await ev(ctx, "membership.frozen", s.memberId, { from: plan.from, to: plan.until, days: plan.days, newEnd: plan.newEnd, reason: cleanText(reason) });
  await syncMemberStatus(ctx.db, s.memberId, today);
  return plan;
}

export async function unfreezeMembership(ctx: StaffCtx, subscriptionId: string, now = new Date()) {
  need(ctx, "memberships.freeze", "Only the owner can unfreeze a membership.");
  const s = await ctx.db.subscription.findFirst({ where: { id: subscriptionId, member: memberScope(ctx.actor) } });
  if (!s) throw new SalesError("Membership not found.");
  const today = indiaDay(now);
  const plan = planUnfreeze(s, today);
  if (typeof plan === "string") throw new SalesError(plan);
  const cancelled = !s.frozenFrom || plan.until < dayOf(s.frozenFrom);
  const later = await ctx.db.subscription.findMany({ where: { memberId: s.memberId, status: { not: "cancelled" }, startsOn: { gt: s.endsOn }, packageId: null } });
  await ctx.db.subscription.update({
    where: { id: s.id },
    data: {
      endsOn: dateOnly(plan.newEnd), frozenDays: Math.max(0, s.frozenDays - plan.returnedDays),
      frozenFrom: cancelled ? null : s.frozenFrom, frozenUntil: cancelled ? null : dateOnly(plan.until),
    },
  });
  for (const l of later) {
    await ctx.db.subscription.update({ where: { id: l.id }, data: { startsOn: dateOnly(addDays(dayOf(l.startsOn), -plan.returnedDays)), endsOn: dateOnly(addDays(dayOf(l.endsOn), -plan.returnedDays)) } });
  }
  await ev(ctx, "membership.unfrozen", s.memberId, { returnedDays: plan.returnedDays, newEnd: plan.newEnd });
  await syncMemberStatus(ctx.db, s.memberId, today);
  return plan;
}

// ─────────────── PT sessions ───────────────

/** Mark one PT session done (+1) or undo one (-1). */
export async function markPtSession(ctx: StaffCtx, subscriptionId: string, delta: 1 | -1, now = new Date()) {
  need(ctx, "pt.markSession");
  const s = await ctx.db.subscription.findFirst({ where: { id: subscriptionId, member: memberScope(ctx.actor) }, include: { package: true } });
  if (!s || kindOf(s) !== "pt" || s.sessionsTotal == null) throw new SalesError("PT package not found.");
  if (s.status === "cancelled") throw new SalesError("This package was cancelled.");
  const used = s.sessionsUsed + delta;
  if (used < 0) throw new SalesError("No sessions to undo.");
  if (used > s.sessionsTotal) throw new SalesError("All sessions are used. Sell a new package.");
  if (delta > 0 && stateOn(s, indiaDay(now)) === "ended") throw new SalesError("This package has run out of days. Sell a new one.");
  if (delta > 0 && stateOn(s, indiaDay(now)) === "upcoming") throw new SalesError(`This package starts on ${dayOf(s.startsOn)}.`);
  // Guard against two taps at once: only update if nobody changed the count meanwhile.
  const r = await ctx.db.subscription.updateMany({ where: { id: s.id, sessionsUsed: s.sessionsUsed }, data: { sessionsUsed: used } });
  if (!r.count) throw new SalesError("Someone just changed this. Refresh and try again.");
  await ev(ctx, delta > 0 ? "pt.session_done" : "pt.session_undone", s.memberId, { used, total: s.sessionsTotal, package: s.package?.name ?? "PT" });
  return { used, total: s.sessionsTotal };
}

// ─────────────── Member side ───────────────

/** Member says "I've paid" on the gym's UPI QR. Staff confirm it once they see the money. */
export async function memberReportsPayment(ctx: MemberCtx, input: { amountPaise: number; reference: string }, now = new Date()) {
  const ref = cleanText(input.reference, 40)?.replace(/\s/g, "") ?? "";
  if (!/^[A-Za-z0-9]{6,40}$/.test(ref)) throw new SalesError("Enter the UPI reference (UTR) from your payment app. It's 12 digits on most apps.");
  if (!Number.isInteger(input.amountPaise) || input.amountPaise <= 0) throw new SalesError("Enter the amount you paid.");
  const [dues, pending] = await Promise.all([
    memberDues(ctx.db, ctx.actor.memberId),
    ctx.db.payment.findMany({ where: { memberId: ctx.actor.memberId, status: "pending" }, select: { subscriptionId: true, amountPaise: true, reference: true } }),
  ]);
  if (pending.some((p) => p.reference === ref)) throw new SalesError("You've already sent this reference. The gym will confirm it soon.");
  // What is owed, less what is already waiting for a check.
  const open = dues
    .map((d) => ({ subId: d.subId, duePaise: d.duePaise - pending.filter((p) => p.subscriptionId === d.subId).reduce((a, p) => a + p.amountPaise, 0) }))
    .filter((d) => d.duePaise > 0);
  if (!open.length) throw new SalesError("Nothing is owed right now.");
  const parts = allocate(input.amountPaise, open);
  if (!parts) throw new SalesError("That's more than you owe. Check the amount.");
  for (const part of parts) {
    await ctx.db.payment.create({
      data: {
        gymId: ctx.actor.gymId, memberId: ctx.actor.memberId, subscriptionId: part.subId, amountPaise: part.amountPaise, method: "upi",
        reference: ref, status: "pending", source: "member", paidAt: now,
      },
    });
  }
  await ev(ctx, "payment.reported", ctx.actor.memberId, { amountPaise: input.amountPaise, reference: ref });
}

// ─────────────── Nightly ───────────────

/**
 * Daily housekeeping for one gym, safe to run twice: memberships past their end are marked
 * ended, and member statuses follow (frozen → paused, freeze over → active, nothing current →
 * lapsed). Called by /api/cron/memberships; the nightly risk job can call it too.
 */
export async function refreshMemberships(db: GymDb, gymId: string, today: string) {
  const ended = await db.subscription.updateMany({ where: { status: "active", endsOn: { lt: dateOnly(today) } }, data: { status: "ended" } });
  // PT packages with every session used end too.
  const ptDone = await db.subscription.findMany({ where: { status: "active", sessionsTotal: { not: null } }, select: { id: true, sessionsTotal: true, sessionsUsed: true } });
  const doneIds = ptDone.filter((s) => s.sessionsUsed >= (s.sessionsTotal ?? Infinity)).map((s) => s.id);
  if (doneIds.length) await db.subscription.updateMany({ where: { id: { in: doneIds } }, data: { status: "ended" } });
  const members = await db.member.findMany({
    where: { status: { in: ["active", "at_risk", "paused", "lapsed"] }, subscriptions: { some: {} } },
    select: { id: true, status: true },
  });
  const changes: { memberId: string; from: string; to: string }[] = [];
  for (const m of members) {
    const to = await syncMemberStatus(db, m.id, today);
    if (to && to !== m.status) {
      changes.push({ memberId: m.id, from: m.status, to });
      await recordEvent(db, gymId, { type: "member.status_changed", subjectType: "member", subjectId: m.id, data: { from: m.status, to, by: "memberships" } });
    }
  }
  return { ended: ended.count + doneIds.length, statusChanges: changes };
}

