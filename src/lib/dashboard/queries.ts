import "server-only";
import { RULES } from "@/config/rules";
import type { StaffCtx } from "@/lib/members/service";
import { delta, dailyCounts, periods } from "./metrics";

/**
 * Reads behind the owner dashboard. Counts come from members, visits, alerts and events
 * (design rule 8). Owner only; trainers never reach these.
 *
 * Conversions count these events. Today "Mark joined" writes member.joined; when the memberships
 * stream records the first paid membership, add its event type here.
 */
export const CONVERSION_EVENTS = ["member.joined"];

const STATUS_ORDER = ["enquiry", "trial", "active", "at_risk", "paused", "lapsed", "gone", "closed"] as const;

export async function dashboardData(ctx: StaffCtx, days: number, now = new Date()) {
  const p = periods(days, now);
  const db = ctx.db;
  const count = (type: string | string[], from: Date, to: Date) =>
    db.event.count({ where: { type: Array.isArray(type) ? { in: type } : type, at: { gte: from, lt: to } } });

  const [
    statusRows, leadsNow, leadsBefore, joinedNow, joinedBefore, visitsNow, visitsBefore,
    openAlerts, trainers, loadRows, atRiskNow,
  ] = await Promise.all([
    db.member.groupBy({ by: ["status"], _count: true }),
    count("member.lead_created", p.from, p.to),
    count("member.lead_created", p.prevFrom, p.prevTo),
    count(CONVERSION_EVENTS, p.from, p.to),
    count(CONVERSION_EVENTS, p.prevFrom, p.prevTo),
    db.visit.findMany({ where: { at: { gte: p.from, lt: p.to } }, select: { at: true, memberId: true } }),
    db.visit.count({ where: { at: { gte: p.prevFrom, lt: p.prevTo } } }),
    db.alert.findMany({
      where: { OR: [{ status: "open" }, { status: "snoozed", snoozedUntil: { lte: now } }] },
      select: { kind: true, data: true, member: { select: { trainerId: true } } },
    }),
    db.staff.findMany({ where: { role: "trainer", active: true }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.member.groupBy({ by: ["trainerId", "status"], where: { status: { in: ["trial", "active", "at_risk"] } }, _count: true }),
    db.member.count({ where: { status: "at_risk" } }),
  ]);

  const byStatus = new Map(statusRows.map((r) => [r.status as string, r._count]));
  const members = STATUS_ORDER.map((s) => ({ status: s, n: byStatus.get(s) ?? 0 }));
  const kindCount = (k: string) => openAlerts.filter((a) => a.kind === k).length;
  const duesPaise = openAlerts
    .filter((a) => a.kind === "dues")
    .reduce((sum, a) => sum + Number((a.data as Record<string, unknown>)?.balancePaise ?? 0), 0);

  const trainerLoad = [...trainers, { id: null as string | null, name: "No trainer" }].map((t) => {
    const mine = loadRows.filter((r) => r.trainerId === t.id);
    const n = (s: string) => mine.find((r) => r.status === s)?._count ?? 0;
    return {
      id: t.id,
      name: t.name,
      members: n("active") + n("at_risk"),
      trials: n("trial"),
      atRisk: n("at_risk"),
      openAlerts: openAlerts.filter((a) => a.member.trainerId === t.id).length,
    };
  }).filter((t) => t.id !== null || t.members + t.trials + t.openAlerts > 0);

  return {
    range: p,
    days,
    members,
    paying: (byStatus.get("active") ?? 0) + (byStatus.get("at_risk") ?? 0),
    leads: delta(leadsNow, leadsBefore),
    conversions: delta(joinedNow, joinedBefore),
    visits: delta(visitsNow.length, visitsBefore),
    uniqueVisitors: new Set(visitsNow.map((v) => v.memberId)).size,
    attendance: dailyCounts(visitsNow.map((v) => v.at), p.firstDay, days),
    atRisk: atRiskNow,
    renewalsDue: kindCount("renewal_due"),
    renewalsOverdue: kindCount("renewal_overdue"),
    trialsEnding: kindCount("trial_ending"),
    dues: { count: kindCount("dues"), paise: duesPaise },
    openAlerts: openAlerts.length,
    trainerLoad,
    renewalWindowDays: RULES.atRisk.endingWithinDays,
  };
}
export type DashboardData = Awaited<ReturnType<typeof dashboardData>>;
