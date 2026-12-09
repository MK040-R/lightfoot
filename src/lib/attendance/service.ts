import "server-only";
import type { MemberStatus, VisitMethod } from "@/generated/prisma/client";
import { RULES, RULES_VERSION } from "@/config/rules";
import { can, memberOwnedScope, memberScope, type Actor } from "@/lib/access";
import type { GymDb } from "@/lib/db/scoped";
import { recordEvent } from "@/lib/events";
import { addDays, dateOnly, dayOf, indiaDay } from "@/lib/members/dates";
import { checkInVerdict, VERDICT_TEXT, type Reading } from "./geo";
import { attendanceStats } from "./stats";

/**
 * Attendance: member check-in from the app (gym QR or the Home button, location checked) and
 * check-in marked by a trainer or the owner. One visit per member per India day; the first one
 * of the day earns the check-in point (decided 8 Dec 2026: 1 point a day, no other conditions).
 */
export class AttendanceError extends Error {}

type Ctx = { actor: Actor; db: GymDb };
type StaffCtx = { actor: Extract<Actor, { kind: "staff" }>; db: GymDb };
type MemberCtx = { actor: Extract<Actor, { kind: "member" }>; db: GymDb };

/** Who can check in. Lapsed, gone and closed don't: their membership or lead has ended. */
export const CAN_CHECK_IN: readonly MemberStatus[] = ["enquiry", "trial", "active", "at_risk", "paused"];

export type CheckInResult = { status: "checked_in" | "already"; day: string; at: Date; points: number };

async function recordVisit(
  ctx: Ctx,
  memberId: string,
  v: { method: VisitMethod; now: Date; distanceM?: number; accuracyM?: number; recordedBy?: string },
): Promise<CheckInResult> {
  const day = indiaDay(v.now);
  const { count } = await ctx.db.visit.createMany({
    data: [{
      gymId: ctx.actor.gymId, memberId, day: dateOnly(day), at: v.now, method: v.method,
      distanceM: v.distanceM ?? null, accuracyM: v.accuracyM ?? null, recordedBy: v.recordedBy ?? null,
    }],
    skipDuplicates: true, // (member_id, day) is unique: a second check-in the same day is a no-op
  });
  const visit = await ctx.db.visit.findFirstOrThrow({ where: { memberId, day: dateOnly(day) } });
  if (!count) return { status: "already", day, at: visit.at, points: 0 };

  const points = RULES.checkIn.pointsPerDay;
  await ctx.db.pointsEntry.create({ data: { gymId: ctx.actor.gymId, memberId, points, reason: `check_in:${day}` } });
  await recordEvent(ctx.db, ctx.actor.gymId, {
    type: "visit.checked_in", subjectType: "member", subjectId: memberId, actorId: ctx.actor.userId,
    data: { method: v.method, day, visitId: visit.id, distanceM: v.distanceM ?? null, rulesVersion: RULES_VERSION },
  });
  return { status: "checked_in", day, at: visit.at, points };
}

function statusOrThrow(status: MemberStatus, who: "self" | "staff") {
  if (CAN_CHECK_IN.includes(status)) return;
  throw new AttendanceError(who === "self"
    ? "Your membership isn't active, so check-in is off. Talk to the front desk to renew."
    : "This membership has ended or the lead is closed. Renew or reopen it first.");
}

/** Member checks themselves in from the app. Their phone's location must be at the gym. */
export async function selfCheckIn(ctx: MemberCtx, reading: Reading, now = new Date()): Promise<CheckInResult> {
  const member = await ctx.db.member.findFirstOrThrow({ where: { id: ctx.actor.memberId }, select: { status: true } });
  statusOrThrow(member.status, "self");
  const gym = await ctx.db.gym.findFirstOrThrow({ select: { latitude: true, longitude: true } });
  const verdict = checkInVerdict(gym, reading);
  if (!verdict.ok) {
    // Refusals are worth seeing (a gym pin in the wrong place shows up as many "too far" refusals).
    await recordEvent(ctx.db, ctx.actor.gymId, {
      type: "visit.refused", subjectType: "member", subjectId: ctx.actor.memberId, actorId: ctx.actor.userId,
      data: { reason: verdict.reason, distanceM: verdict.distanceM ?? null, accuracyM: verdict.accuracyM ?? null },
    });
    throw new AttendanceError(VERDICT_TEXT[verdict.reason]);
  }
  return recordVisit(ctx, ctx.actor.memberId, { method: "app", now, distanceM: verdict.distanceM, accuracyM: verdict.accuracyM });
}

/** A trainer (their own members) or the owner (anyone) marks a member as in today. */
export async function markVisit(ctx: StaffCtx, memberId: string, now = new Date()): Promise<CheckInResult> {
  if (!can(ctx.actor, "attendance.mark")) throw new AttendanceError("Not allowed");
  const m = await ctx.db.member.findFirst({ where: { AND: [{ id: memberId }, memberScope(ctx.actor)] }, select: { id: true, status: true } });
  if (!m) throw new AttendanceError("Member not found, or not assigned to you.");
  statusOrThrow(m.status, "staff");
  return recordVisit(ctx, m.id, { method: "trainer", now, recordedBy: ctx.actor.userId });
}

/** Undo today's visit (marked by mistake). Takes the day's point back. Only today's, and only staff. */
export async function removeVisit(ctx: StaffCtx, visitId: string, now = new Date()) {
  if (!can(ctx.actor, "attendance.mark")) throw new AttendanceError("Not allowed");
  const v = await ctx.db.visit.findFirst({ where: { id: visitId, ...memberOwnedScope(ctx.actor) } });
  if (!v) throw new AttendanceError("Visit not found.");
  const day = dayOf(v.day);
  if (day !== indiaDay(now)) throw new AttendanceError("Only today's check-in can be removed.");
  await ctx.db.visit.delete({ where: { id: v.id } });
  await ctx.db.pointsEntry.deleteMany({ where: { memberId: v.memberId, reason: `check_in:${day}` } });
  await recordEvent(ctx.db, ctx.actor.gymId, {
    type: "visit.removed", subjectType: "member", subjectId: v.memberId, actorId: ctx.actor.userId, data: { day, method: v.method },
  });
}

/** Visits, numbers and points for one member, or null if the actor can't see them. */
export async function memberAttendance(ctx: Ctx, memberId: string, now = new Date()) {
  const visible = await ctx.db.member.findFirst({ where: { AND: [{ id: memberId }, memberScope(ctx.actor)] }, select: { id: true } });
  if (!visible) return null;
  const today = indiaDay(now);
  const [visits, points] = await Promise.all([
    ctx.db.visit.findMany({
      where: { memberId, day: { gte: dateOnly(addDays(today, -180)) } },
      orderBy: { day: "desc" },
      select: { id: true, day: true, at: true, method: true, recordedBy: true },
    }),
    ctx.db.pointsEntry.aggregate({ where: { memberId }, _sum: { points: true } }),
  ]);
  const stats = attendanceStats(visits.map((v) => dayOf(v.day)), today);
  return { stats, recent: visits.slice(0, 10), points: points._sum.points ?? 0, today };
}

/** Today's check-ins, newest first, for the people this actor can see. */
export function todaysVisits(ctx: StaffCtx, now = new Date()) {
  return ctx.db.visit.findMany({
    where: { day: dateOnly(indiaDay(now)), ...memberOwnedScope(ctx.actor) },
    orderBy: { at: "desc" },
    select: { id: true, at: true, method: true, member: { select: { id: true, name: true, status: true, trainer: { select: { name: true } } } } },
  });
}

/** Members to mark in by hand: a name or phone search among those who can check in. */
export function findForCheckIn(ctx: StaffCtx, q: string, now = new Date()) {
  const term = q.trim();
  const digits = term.replace(/\D/g, "");
  return ctx.db.member.findMany({
    where: {
      AND: [
        memberScope(ctx.actor),
        { status: { in: [...CAN_CHECK_IN] } },
        term ? { OR: [{ name: { contains: term, mode: "insensitive" } }, ...(digits.length >= 3 ? [{ phone: { contains: digits } }] : [])] } : {},
      ],
    },
    orderBy: { name: "asc" },
    take: term ? 20 : 0,
    select: { id: true, name: true, phone: true, status: true, visits: { where: { day: dateOnly(indiaDay(now)) }, select: { id: true } } },
  });
}
