import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { memberOwnedScope, memberScope } from "@/lib/access";
import type { StaffCtx } from "./service";
import { RULES } from "@/config/rules";
import { can } from "@/lib/access";
import { attendanceStats } from "@/lib/attendance/stats";
import { kindOf, summarise } from "@/lib/memberships/state";
import { addDays, dateOnly, dayOf, endOfIndiaDay, indiaDay } from "./dates";
import { memberCode } from "./format";
import type { MemberRow } from "./table";
import { funnelBySource } from "./lifecycle";

/** Reads behind the Leads and Members screens. All go through memberScope (owner all, trainer assigned). */

const LEADS: Prisma.MemberWhereInput = { status: { in: ["enquiry", "trial", "closed"] } };
const NOT_LEADS: Prisma.MemberWhereInput = { status: { notIn: ["enquiry", "closed"] } };

/** Open follow-ups due today or earlier, oldest first. */
export function listDueFollowUps(ctx: StaffCtx, now = new Date(), take = 50) {
  return ctx.db.followUp.findMany({
    where: { doneAt: null, dueAt: { lt: endOfIndiaDay(now) }, ...memberOwnedScope(ctx.actor) },
    orderBy: { dueAt: "asc" },
    take,
    select: { id: true, kind: true, note: true, dueAt: true, member: { select: { id: true, name: true, phone: true, status: true } } },
  });
}

export type LeadFilter = "open" | "enquiry" | "trial" | "closed";

export async function listLeads(ctx: StaffCtx, filter: LeadFilter) {
  const status: Prisma.MemberWhereInput =
    filter === "open" ? { status: { in: ["enquiry", "trial"] } } : { status: filter };
  return ctx.db.member.findMany({
    where: { AND: [status, memberScope(ctx.actor)] },
    orderBy: { createdAt: "desc" },
    take: 200,
    select: {
      id: true, name: true, phone: true, source: true, status: true, createdAt: true, trialStartsOn: true, trialEndsOn: true, closedReason: true,
      trainer: { select: { name: true } },
      followUps: { where: { doneAt: null }, orderBy: { dueAt: "asc" }, take: 1, select: { dueAt: true, kind: true } },
    },
  });
}

export async function leadCounts(ctx: StaffCtx) {
  const rows = await ctx.db.member.groupBy({ by: ["status"], where: { AND: [LEADS, memberScope(ctx.actor)] }, _count: true });
  const n = (s: string) => rows.find((r) => r.status === s)?._count ?? 0;
  return { open: n("enquiry") + n("trial"), enquiry: n("enquiry"), trial: n("trial"), closed: n("closed") };
}

/**
 * Leads added in the last `days` days, by source. A lead is anyone with a "member.lead_created"
 * event, so members brought in by Excel import don't count as leads. Self sign-up writes the same event.
 */
export async function leadFunnel(ctx: StaffCtx, days = 90, now = new Date()) {
  const since = new Date(now.getTime() - days * 86_400_000);
  const created = await ctx.db.event.findMany({ where: { type: "member.lead_created", subjectType: "member", at: { gte: since } }, select: { subjectId: true } });
  const ids = created.map((e) => e.subjectId).filter((x): x is string => !!x);
  if (!ids.length) return [];
  const rows = await ctx.db.member.findMany({
    where: { AND: [{ id: { in: ids } }, memberScope(ctx.actor)] },
    select: { source: true, status: true, trialStartsOn: true },
  });
  return funnelBySource(rows);
}

export const MEMBER_FILTERS = ["all", "enquiry", "trial", "active", "at_risk", "paused", "lapsed", "gone"] as const;
export type MemberFilter = (typeof MEMBER_FILTERS)[number];

export type MemberQuery = { q?: string; status?: MemberFilter; trainer?: string };

function memberWhere(ctx: StaffCtx, query: MemberQuery): Prisma.MemberWhereInput {
  // Owners see enquiries and closed leads on Leads; trainers have no Leads screen, so they see their own here.
  const base = ctx.actor.role === "owner" ? NOT_LEADS : { status: { not: "closed" as const } };
  const and: Prisma.MemberWhereInput[] = [base, memberScope(ctx.actor)];
  const q = query.q?.trim();
  if (q) {
    const digits = q.replace(/\D/g, "");
    and.push({ OR: [{ name: { contains: q, mode: "insensitive" } }, ...(digits.length >= 3 ? [{ phone: { contains: digits } }] : [])] });
  }
  if (ctx.actor.role === "owner" && query.trainer) and.push({ trainerId: query.trainer === "none" ? null : query.trainer });
  return { AND: and };
}

export function listMembersFiltered(ctx: StaffCtx, query: MemberQuery) {
  const where = memberWhere(ctx, query);
  const status = query.status && query.status !== "all" ? { status: query.status } : {};
  return ctx.db.member.findMany({
    where: { AND: [where, status] },
    orderBy: { name: "asc" },
    take: 500,
    select: {
      id: true, name: true, phone: true, status: true, track: true, source: true, trialEndsOn: true, userId: true,
      trainer: { select: { id: true, name: true } },
      followUps: { where: { doneAt: null }, orderBy: { dueAt: "asc" }, take: 1, select: { dueAt: true } },
    },
  });
}

/** Counts per status chip, for the same search and trainer filter. */
export async function memberCounts(ctx: StaffCtx, query: MemberQuery) {
  const rows = await ctx.db.member.groupBy({ by: ["status"], where: memberWhere(ctx, query), _count: true });
  const counts: Record<string, number> = { all: 0 };
  for (const r of rows) {
    counts[r.status] = r._count;
    counts.all += r._count;
  }
  return counts;
}

export function listTrainers(ctx: StaffCtx) {
  return ctx.db.staff.findMany({ where: { role: "trainer", active: true }, orderBy: { name: "asc" }, select: { id: true, name: true } });
}

/** Everything the member profile shows, or null if the member isn't visible to this actor. */
export async function memberProfile(ctx: StaffCtx, id: string) {
  const member = await ctx.db.member.findFirst({
    where: { AND: [{ id }, memberScope(ctx.actor)] },
    select: {
      id: true, memberNo: true, name: true, phone: true, source: true, status: true, track: true, userId: true, createdAt: true,
      gym: { select: { memberPrefix: true } },
      trialStartsOn: true, trialEndsOn: true, closedReason: true, trainerId: true,
      trainer: { select: { id: true, name: true } },
    },
  });
  if (!member) return null;
  const [openFollowUps, doneFollowUps, events] = await Promise.all([
    ctx.db.followUp.findMany({ where: { memberId: id, doneAt: null }, orderBy: { dueAt: "asc" }, select: { id: true, kind: true, note: true, dueAt: true } }),
    ctx.db.followUp.findMany({ where: { memberId: id, doneAt: { not: null } }, orderBy: { doneAt: "desc" }, take: 5, select: { id: true, kind: true, note: true, doneAt: true } }),
    ctx.db.event.findMany({ where: { subjectType: "member", subjectId: id }, orderBy: { at: "desc" }, take: 25, select: { id: true, type: true, data: true, at: true, actorId: true } }),
  ]);
  return { member, openFollowUps, doneFollowUps, events };
}

/**
 * Every row of the Members table, with the numbers each column needs. Filtering, sorting and
 * search happen in the browser, so this loads the whole list (members only: leads live on Leads
 * for owners). Money is left out for viewers without sales.view.
 */
function planName(content: unknown): string | null {
  if (!content) return null;
  return (content as { name?: string }).name ?? "Workout plan";
}

export async function listMemberTable(ctx: StaffCtx, now = new Date()): Promise<{ rows: MemberRow[]; today: string }> {
  const today = indiaDay(now);
  const since = dateOnly(addDays(today, -7 * 26)); // enough for a half-year streak
  const money = can(ctx.actor, "sales.view");
  const [gym, members] = await Promise.all([
    ctx.db.gym.findFirst({ select: { memberPrefix: true } }),
    ctx.db.member.findMany({
      where: memberWhere(ctx, {}),
      orderBy: { name: "asc" },
      take: 3000,
      select: {
        id: true, memberNo: true, name: true, phone: true, status: true, createdAt: true, trialEndsOn: true,
        trainer: { select: { id: true, name: true } },
        subscriptions: {
          where: { status: { not: "cancelled" } },
          select: {
            id: true, planId: true, packageId: true, startsOn: true, endsOn: true, status: true, pricePaise: true,
            sessionsTotal: true, sessionsUsed: true, frozenFrom: true, frozenUntil: true, frozenDays: true,
            plan: { select: { name: true } },
          },
        },
        payments: money ? { where: { status: "paid" }, select: { subscriptionId: true, amountPaise: true, status: true } } : false,
        visits: { where: { day: { gte: since } }, select: { day: true } },
        testSessions: { where: { status: "completed" }, orderBy: { completedAt: "desc" }, take: 1, select: { completedAt: true } },
        bookings: { where: { status: "booked", slot: { startsAt: { gte: now } } }, orderBy: { slot: { startsAt: "asc" } }, take: 1, select: { slot: { select: { startsAt: true } } } },
        workoutPlans: { orderBy: { createdAt: "desc" }, take: 1, select: { versions: { where: { status: "approved" }, take: 1, select: { content: true } } } },
      },
    }),
  ]);
  const prefix = gym?.memberPrefix ?? "";
  const rows = members.map((m): MemberRow => {
    const s = summarise(m.subscriptions, m.payments ?? [], today);
    const memberships = m.subscriptions.filter((x) => kindOf(x) === "membership").map((x) => dayOf(x.startsOn)).sort();
    const isLead = m.status === "enquiry" || m.status === "trial";
    const att = attendanceStats(m.visits.map((v) => dayOf(v.day)), today);
    const lastTest = m.testSessions[0]?.completedAt ? indiaDay(m.testSessions[0].completedAt) : null;
    const current = s.membership ?? s.nextMembership;
    return {
      id: m.id,
      code: memberCode(prefix, m.memberNo),
      no: m.memberNo,
      name: m.name,
      phone: m.phone,
      status: m.status,
      trainerId: m.trainer?.id ?? null,
      trainerName: m.trainer?.name ?? null,
      joinedOn: memberships[0] ?? (isLead ? null : indiaDay(m.createdAt)),
      plan: current ? m.subscriptions.find((x) => x.id === current.id)?.plan?.name ?? "Membership" : null,
      pt: !!s.pt,
      ptLeft: s.ptSessionsLeft,
      endsOn: s.coveredUntil,
      trialEndsOn: m.status === "trial" && m.trialEndsOn ? dayOf(m.trialEndsOn) : null,
      duePaise: money ? s.duePaise : null,
      lastVisit: att.lastVisit,
      perWeek: att.perWeek,
      streak: att.weekStreak,
      lastTest,
      retestDue: lastTest ? addDays(lastTest, RULES.retest.everyDays) : null,
      nextSession: m.bookings[0]?.slot.startsAt.toISOString() ?? null,
      workout: planName(m.workoutPlans[0]?.versions[0]?.content),
    };
  });
  return { rows, today };
}
