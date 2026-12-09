import "server-only";
import { memberOwnedScope, memberScope, type Actor } from "@/lib/access";
import type { GymDb } from "@/lib/db/scoped";
import { RULES } from "@/config/rules";
import { addDays, atIndiaTime, dayOf, indiaDay } from "@/lib/members/dates";
import { dueFor, kindOf, stateOn, summarise, type SubRow } from "./state";

/** Merge the rows of one split payment (same member, time, method, reference, status) for display. */
export function groupPayments<T extends { memberId: string; paidAt: Date; method: string; reference: string | null; status: string; amountPaise: number }>(rows: T[]): (T & { parts: number })[] {
  const out = new Map<string, T & { parts: number }>();
  for (const r of rows) {
    const k = [r.memberId, r.paidAt.toISOString(), r.method, r.reference ?? "", r.status].join("|");
    const g = out.get(k);
    if (g) { g.amountPaise += r.amountPaise; g.parts++; } else out.set(k, { ...r, parts: 1 });
  }
  return [...out.values()];
}

/** Reads behind Sales, the member's money card, the join flow and the member's own Pay card. */

type Ctx = { actor: Actor; db: GymDb };

export function listPlans(ctx: Ctx, onSaleOnly = false) {
  return ctx.db.membershipPlan.findMany({ where: onSaleOnly ? { active: true } : {}, orderBy: [{ active: "desc" }, { durationDays: "asc" }, { pricePaise: "asc" }] });
}

export function listPackages(ctx: Ctx, onSaleOnly = false) {
  return ctx.db.ptPackage.findMany({ where: onSaleOnly ? { active: true } : {}, orderBy: [{ active: "desc" }, { sessions: "asc" }, { pricePaise: "asc" }] });
}

export function paymentAccount(ctx: Ctx) {
  return ctx.db.paymentAccount.findFirst({ select: { upiId: true, upiName: true, provider: true, providerAccount: true, providerStatus: true } });
}

/** Everything about one member's money: memberships, PT, payments, dues. Caller checks visibility. */
export async function memberMoney(ctx: Ctx, memberId: string, now = new Date()) {
  const today = indiaDay(now);
  const [subs, payments] = await Promise.all([
    ctx.db.subscription.findMany({
      where: { memberId },
      orderBy: { startsOn: "desc" },
      include: { plan: { select: { name: true, maxFreezeDays: true } }, package: { select: { name: true } }, trainer: { select: { name: true } } },
    }),
    ctx.db.payment.findMany({ where: { memberId }, orderBy: { paidAt: "desc" } }),
  ]);
  const rows = subs.map((s) => ({
    ...s,
    kind: kindOf(s),
    state: stateOn(s, today),
    duePaise: dueFor(s, payments),
    name: s.plan?.name ?? s.package?.name ?? (kindOf(s) === "pt" ? "PT package" : "Membership"),
  }));
  return { today, subs: rows, payments, history: groupPayments(payments), summary: summarise(subs, payments, today), pending: groupPayments(payments.filter((p) => p.status === "pending")) };
}

/** Sales overview for the owner: dues, renewals coming up, payments waiting for a check, takings. */
export async function salesOverview(ctx: Ctx, now = new Date()) {
  const today = indiaDay(now);
  const monthStart = today.slice(0, 8) + "01";
  const scope = memberOwnedScope(ctx.actor);
  const [subs, payments, pending, monthPayments] = await Promise.all([
    ctx.db.subscription.findMany({
      where: { status: { not: "cancelled" }, ...scope },
      select: {
        id: true, memberId: true, planId: true, packageId: true, startsOn: true, endsOn: true, status: true, pricePaise: true,
        sessionsTotal: true, sessionsUsed: true, frozenFrom: true, frozenUntil: true, frozenDays: true,
        plan: { select: { name: true } }, package: { select: { name: true } },
        member: { select: { id: true, name: true, phone: true, status: true } },
      },
    }),
    ctx.db.payment.findMany({ where: { status: "paid", ...scope }, select: { subscriptionId: true, amountPaise: true, status: true } }),
    ctx.db.payment.findMany({
      where: { status: "pending", ...scope },
      orderBy: { createdAt: "asc" },
      include: { member: { select: { id: true, name: true, phone: true } } },
    }),
    ctx.db.payment.findMany({
      where: { status: "paid", paidAt: { gte: atIndiaTime(monthStart, 0) }, ...scope },
      orderBy: { paidAt: "desc" },
      include: { member: { select: { id: true, name: true } } },
    }),
  ]);

  // Dues by member.
  const dueBy = new Map<string, { member: { id: string; name: string; phone: string }; duePaise: number; items: string[] }>();
  for (const s of subs) {
    const due = dueFor(s as SubRow, payments);
    if (due <= 0) continue;
    const row = dueBy.get(s.memberId) ?? { member: s.member, duePaise: 0, items: [] };
    row.duePaise += due;
    row.items.push(s.plan?.name ?? s.package?.name ?? "Membership");
    dueBy.set(s.memberId, row);
  }
  const dues = [...dueBy.values()].sort((a, b) => b.duePaise - a.duePaise);

  // Renewals: memberships ending within the window (or ended in the last 30 days) with no later one bought.
  const horizon = addDays(today, RULES.memberships.renewalsDueWithinDays);
  const since = addDays(today, -30);
  const memberships = subs.filter((s) => kindOf(s) === "membership");
  const latestEnd = new Map<string, string>();
  for (const s of memberships) {
    const e = dayOf(s.endsOn);
    if ((latestEnd.get(s.memberId) ?? "") < e) latestEnd.set(s.memberId, e);
  }
  const renewals = memberships
    .filter((s) => dayOf(s.endsOn) === latestEnd.get(s.memberId) && dayOf(s.endsOn) <= horizon && dayOf(s.endsOn) >= since)
    .filter((s) => !["closed", "gone"].includes(s.member.status))
    .map((s) => ({ subId: s.id, member: s.member, plan: s.plan?.name ?? "Membership", endsOn: dayOf(s.endsOn), lapsed: dayOf(s.endsOn) < today }))
    .sort((a, b) => a.endsOn.localeCompare(b.endsOn));

  const byMethod = new Map<string, number>();
  for (const p of monthPayments) byMethod.set(p.method, (byMethod.get(p.method) ?? 0) + p.amountPaise);

  return {
    today,
    dues,
    duesTotal: dues.reduce((a, d) => a + d.duePaise, 0),
    renewals,
    pending: groupPayments(pending),
    month: {
      start: monthStart,
      totalPaise: monthPayments.reduce((a, p) => a + p.amountPaise, 0),
      count: groupPayments(monthPayments).length,
      byMethod: [...byMethod.entries()].sort((a, b) => b[1] - a[1]),
    },
    recent: groupPayments(monthPayments).slice(0, 30),
  };
}

/** Payments list (owner), newest first, with who recorded them. */
export async function listPayments(ctx: Ctx, opts: { from: string; to: string }) {
  const rows = await ctx.db.payment.findMany({
    where: { paidAt: { gte: atIndiaTime(opts.from, 0), lt: atIndiaTime(addDays(opts.to, 1), 0) }, ...memberOwnedScope(ctx.actor) },
    orderBy: { paidAt: "desc" },
    take: 500,
    include: { member: { select: { id: true, name: true } }, subscription: { select: { plan: { select: { name: true } }, package: { select: { name: true } } } } },
  });
  const staff = await ctx.db.staff.findMany({ where: { userId: { in: [...new Set(rows.map((r) => r.recordedBy).filter((x): x is string => !!x))] } }, select: { userId: true, name: true } });
  const nameOf = new Map(staff.map((s) => [s.userId, s.name]));
  return groupPayments(rows).map((r) => ({ ...r, recordedByName: r.recordedBy ? nameOf.get(r.recordedBy) ?? null : null }));
}

/** Member lookup for the join flow, with visibility checked. */
export function visibleMemberForSale(ctx: Ctx, memberId: string) {
  return ctx.db.member.findFirst({
    where: { AND: [{ id: memberId }, memberScope(ctx.actor)] },
    select: { id: true, name: true, phone: true, status: true, track: true, trainerId: true, trainer: { select: { name: true } } },
  });
}

