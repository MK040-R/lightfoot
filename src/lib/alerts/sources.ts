import "server-only";
import type { GymDb } from "@/lib/db/scoped";
import { addDays, dateOnly, endOfIndiaDay, indiaDay } from "@/lib/members/dates";
import type { GymSnap, MemberSnap, SubscriptionSnap } from "./rules";

/**
 * Read interfaces for the alerts engine. Everything the rules need from other parts of the app
 * is read here and nowhere else, so when attendance (visits) and memberships/payments change
 * shape, only this file changes:
 *
 *   lastVisits()     last check-in per member, and when the gym started recording check-ins   (attendance)
 *   subscriptions()  memberships and PT packages, with price and amount paid so far             (memberships, payments)
 *   followUps()      open follow-ups, and whether a trial already has its "trial ends" follow-up (leads)
 *
 * Dues = the price agreed at sale (after any discount) minus paid payments against the subscription.
 * Pending (member says they paid), rejected and undone payments don't count. Cancelled sales are left out.
 * Imported memberships have no price (0), so they never show dues.
 */

export async function lastVisits(db: GymDb) {
  const [byMember, first] = await Promise.all([
    db.visit.groupBy({ by: ["memberId"], _max: { at: true } }),
    db.visit.aggregate({ _min: { at: true } }),
  ]);
  return {
    attendanceSince: first._min.at ?? null,
    last: new Map(byMember.map((r) => [r.memberId, r._max.at ?? null])),
  };
}

export async function subscriptions(db: GymDb, now: Date): Promise<Map<string, SubscriptionSnap[]>> {
  // Old, finished subscriptions don't matter once past the overdue window; a year covers it.
  const since = dateOnly(addDays(indiaDay(now), -365));
  const rows = await db.subscription.findMany({
    where: { endsOn: { gte: since }, status: { not: "cancelled" } },
    select: {
      id: true, memberId: true, startsOn: true, endsOn: true, status: true, planId: true, packageId: true, pricePaise: true,
      plan: { select: { name: true, pricePaise: true } },
      package: { select: { name: true, pricePaise: true } },
    },
  });
  const paid = rows.length
    ? await db.payment.groupBy({ by: ["subscriptionId"], where: { subscriptionId: { in: rows.map((r) => r.id) }, status: "paid" }, _sum: { amountPaise: true } })
    : [];
  const paidBy = new Map(paid.map((p) => [p.subscriptionId, p._sum.amountPaise ?? 0]));
  const out = new Map<string, SubscriptionSnap[]>();
  for (const r of rows) {
    const item: SubscriptionSnap = {
      id: r.id,
      kind: r.packageId ? "pt" : "plan",
      name: r.plan?.name ?? r.package?.name ?? "Membership",
      startsOn: r.startsOn,
      endsOn: r.endsOn,
      status: r.status,
      pricePaise: r.pricePaise > 0 ? r.pricePaise : null,
      paidPaise: paidBy.get(r.id) ?? 0,
    };
    out.set(r.memberId, [...(out.get(r.memberId) ?? []), item]);
  }
  return out;
}

export async function followUps(db: GymDb, now: Date) {
  const [open, trialEnds] = await Promise.all([
    db.followUp.findMany({ where: { doneAt: null, dueAt: { lt: endOfIndiaDay(now) } }, select: { id: true, memberId: true, kind: true, dueAt: true, note: true } }),
    db.followUp.findMany({ where: { kind: "trial_end", member: { status: "trial" } }, select: { memberId: true, dueAt: true, member: { select: { trialStartsOn: true } } } }),
  ]);
  const openBy = new Map<string, MemberSnap["openFollowUps"]>();
  for (const f of open) openBy.set(f.memberId, [...(openBy.get(f.memberId) ?? []), f]);
  const trialEnd = new Set(trialEnds.filter((f) => !f.member.trialStartsOn || f.dueAt >= f.member.trialStartsOn).map((f) => f.memberId));
  return { openBy, trialEnd };
}

/** Everything the rules need for one gym. */
export async function readGymSnapshot(db: GymDb, now: Date): Promise<GymSnap> {
  const [members, visits, subs, fups] = await Promise.all([
    db.member.findMany({
      where: { status: { notIn: ["closed", "gone"] } },
      select: { id: true, name: true, status: true, createdAt: true, trialEndsOn: true, pausedUntil: true },
    }),
    lastVisits(db),
    subscriptions(db, now),
    followUps(db, now),
  ]);
  return {
    attendanceSince: visits.attendanceSince,
    members: members.map((m) => ({
      ...m,
      lastVisitAt: visits.last.get(m.id) ?? null,
      subscriptions: subs.get(m.id) ?? [],
      openFollowUps: fups.openBy.get(m.id) ?? [],
      hasTrialEndFollowUp: fups.trialEnd.has(m.id),
    })),
  };
}
