import "server-only";
import { randomUUID } from "node:crypto";
import { RULES } from "@/config/rules";
import type { Prisma } from "@/generated/prisma/client";
import { can, memberScope } from "@/lib/access";
import type { GymDb } from "@/lib/db/scoped";
import { recordEvent } from "@/lib/events";
import { DAYS, hoursSchema, type Day } from "@/lib/gym-setup/hours";
import { addDays, dayOf, indiaDay, isDay, showDay } from "@/lib/members/dates";
import type { MemberCtx, StaffCtx } from "@/lib/memberships/service";
import { at, freeStarts, overlaps, repeatDays, showTime, trainerHours, type Span } from "./slots";

/**
 * PT sessions. A session is a booking in a trainer's slot, against the member's PT package.
 *   booked → attended   uses one session
 *   booked → no_show    uses one session (the trainer turned up; most Indian gyms charge it)
 *   booked → cancelled  uses nothing
 *   attended / no_show → booked   undo, gives the session back
 * A package can't have more sessions booked than it has left.
 */
export class PtError extends Error {}

const MIN = 60_000;

type Ev = Record<string, string | number | boolean | null>;
function ev(ctx: StaffCtx | MemberCtx, type: string, memberId: string, data: Ev = {}) {
  return recordEvent(ctx.db, ctx.actor.gymId, { type, subjectType: "member", subjectId: memberId, actorId: ctx.actor.userId, data });
}

/** The PT package a member trains on now: active, not cancelled, sessions left. Latest first. */
export async function currentPackage(db: GymDb, memberId: string, today: string) {
  const subs = await db.subscription.findMany({
    where: { memberId, packageId: { not: null }, status: { in: ["active", "paused"] }, sessionsTotal: { not: null } },
    orderBy: { startsOn: "asc" },
    include: { package: { select: { name: true } }, member: { select: { trainerId: true } } },
  });
  return subs.find((s) => dayOf(s.endsOn) >= today && s.sessionsUsed < (s.sessionsTotal ?? 0)) ?? null;
}

type Pkg = NonNullable<Awaited<ReturnType<typeof currentPackage>>>;

/** Who runs this package's sessions: the PT trainer on the package, else the member's trainer. */
export function packageTrainer(p: Pick<Pkg, "trainerId" | "member">): string | null {
  return p.trainerId ?? p.member.trainerId;
}

async function booked(db: GymDb, subscriptionId: string) {
  return db.booking.count({ where: { subscriptionId, status: "booked" } });
}

async function busyFor(db: GymDb, where: Prisma.BookingWhereInput, from: Date, to: Date): Promise<Span[]> {
  const rows = await db.booking.findMany({
    where: { AND: [where, { status: { not: "cancelled" } }, { slot: { startsAt: { lt: to }, endsAt: { gt: from } } }] },
    select: { slot: { select: { startsAt: true, endsAt: true } } },
  });
  return rows.map((r) => ({ start: r.slot.startsAt, end: r.slot.endsAt }));
}

/** Use or give back one session on a package. Guarded against two taps at once. */
async function spendSession(db: GymDb, subscriptionId: string, delta: 1 | -1) {
  const s = await db.subscription.findFirst({ where: { id: subscriptionId } });
  if (!s || s.sessionsTotal == null) throw new PtError("PT package not found.");
  const used = s.sessionsUsed + delta;
  if (used < 0) return; // nothing to give back (package was reset by hand)
  if (used > s.sessionsTotal) throw new PtError("All sessions on this package are used. Sell a new package first.");
  const r = await db.subscription.updateMany({ where: { id: s.id, sessionsUsed: s.sessionsUsed }, data: { sessionsUsed: used } });
  if (!r.count) throw new PtError("Someone just changed this package. Refresh and try again.");
}

// ─────────────── Trainer hours ───────────────

/** Save a trainer's PT hours and session length. Trainers edit their own; the owner edits anyone's. */
export async function saveTrainerHours(ctx: StaffCtx, trainerId: string, input: { hours: unknown; sessionMins: number }) {
  if (ctx.actor.role !== "owner" && trainerId !== ctx.actor.staffId) throw new PtError("You can only change your own hours.");
  const parsed = hoursSchema.safeParse(input.hours);
  if (!parsed.success) throw new PtError(parsed.error.issues[0]?.message ?? "Check the times.");
  if (!Number.isInteger(input.sessionMins) || input.sessionMins < 15 || input.sessionMins > 180) throw new PtError("A session is 15 to 180 minutes.");
  const r = await ctx.db.staff.updateMany({ where: { id: trainerId }, data: { workHours: parsed.data, sessionMins: input.sessionMins } });
  if (!r.count) throw new PtError("Trainer not found.");
}

// ─────────────── Booking ───────────────

export type BookResult = { booked: string[]; skipped: { day: string; why: string }[] };

/**
 * Staff book a member's PT session, optionally every week on chosen weekdays. Occurrences that
 * clash, fall outside the package dates or exceed the sessions left are skipped and reported.
 */
export async function bookSessions(
  ctx: StaffCtx,
  input: { memberId: string; day: string; time: string; repeat?: { weekdays: Day[]; weeks: number }; note?: string | null },
  now = new Date(),
): Promise<BookResult> {
  if (!can(ctx.actor, "pt.markSession")) throw new PtError("You can't book PT sessions.");
  if (!isDay(input.day)) throw new PtError("Pick a date.");
  if (!at(input.day, input.time)) throw new PtError("Pick a time, like 07:00.");
  const today = indiaDay(now);
  if (input.day < addDays(today, -1)) throw new PtError("That date has passed.");
  const pkg = await currentPackage(ctx.db, input.memberId, today);
  const member = await ctx.db.member.findFirst({ where: { id: input.memberId }, select: { id: true, name: true, trainerId: true } });
  if (!member) throw new PtError("Member not found.");
  if (!pkg) throw new PtError(`${member.name} has no PT package with sessions left. Add one from their profile.`);
  const trainerId = packageTrainer(pkg);
  if (!trainerId) throw new PtError("This package has no trainer. Set one on the member first.");
  if (ctx.actor.role === "trainer" && trainerId !== ctx.actor.staffId && member.trainerId !== ctx.actor.staffId) {
    throw new PtError("This member trains with another trainer.");
  }
  const trainer = await ctx.db.staff.findFirst({ where: { id: trainerId }, select: { id: true, name: true, sessionMins: true } });
  if (!trainer) throw new PtError("Trainer not found.");

  const weeks = Math.min(Math.max(input.repeat?.weeks ?? 1, 1), RULES.pt.maxRepeatWeeks);
  const days = input.repeat?.weekdays.length ? repeatDays(input.day, input.repeat.weekdays, weeks) : [input.day];
  let left = (pkg.sessionsTotal ?? 0) - pkg.sessionsUsed - (await booked(ctx.db, pkg.id));
  const mins = trainer.sessionMins;
  const first = at(days[0]!, input.time)!;
  const last = new Date(at(days.at(-1)!, input.time)!.getTime() + mins * MIN);
  const [trainerBusy, memberBusy] = await Promise.all([
    busyFor(ctx.db, { slot: { trainerId } }, first, last),
    busyFor(ctx.db, { memberId: member.id }, first, last),
  ]);

  const result: BookResult = { booked: [], skipped: [] };
  const seriesId = days.length > 1 ? randomUUID() : null;
  for (const day of days) {
    const start = at(day, input.time)!;
    const span = { start, end: new Date(start.getTime() + mins * MIN) };
    let why: string | null = null;
    if (left <= 0) why = "no sessions left on the package";
    else if (day < dayOf(pkg.startsOn)) why = "before the package starts";
    else if (day > dayOf(pkg.endsOn)) why = "after the package ends";
    else if (span.end <= now) why = "already over";
    else if (trainerBusy.some((b) => overlaps(span, b))) why = `${trainer.name.split(" ")[0]} is busy`;
    else if (memberBusy.some((b) => overlaps(span, b))) why = `${member.name.split(" ")[0]} already has a session`;
    if (why) {
      result.skipped.push({ day, why });
      continue;
    }
    const slot = await ctx.db.trainerSlot.create({ data: { gymId: ctx.actor.gymId, trainerId, startsAt: span.start, endsAt: span.end } });
    await ctx.db.booking.create({
      data: {
        gymId: ctx.actor.gymId, slotId: slot.id, memberId: member.id, subscriptionId: pkg.id, seriesId,
        bookedBy: "staff", createdBy: ctx.actor.staffId, note: input.note?.slice(0, 200) || null,
      },
    });
    trainerBusy.push(span);
    memberBusy.push(span);
    left--;
    result.booked.push(day);
  }
  if (result.booked.length) {
    await ev(ctx, "pt.booked", member.id, { sessions: result.booked.length, first: result.booked[0]!, time: showTime(at(input.day, input.time)!), trainerId, trainer: trainer.name });
  }
  return result;
}

/** Free start times with the member's PT trainer, for the next days (member side). */
export async function memberFreeSlots(ctx: MemberCtx, day: string, now = new Date()) {
  const today = indiaDay(now);
  if (!isDay(day) || day < today || day > addDays(today, RULES.pt.memberBookAheadDays)) return { pkg: null, starts: [] as Date[] };
  const pkg = await currentPackage(ctx.db, ctx.actor.memberId, today);
  if (!pkg) return { pkg: null, starts: [] as Date[] };
  const trainerId = packageTrainer(pkg);
  if (!trainerId || day < dayOf(pkg.startsOn) || day > dayOf(pkg.endsOn)) return { pkg, starts: [] as Date[] };
  const [trainer, gym] = await Promise.all([
    ctx.db.staff.findFirst({ where: { id: trainerId, active: true }, select: { workHours: true, sessionMins: true } }),
    ctx.db.gym.findFirst({ select: { hours: true } }),
  ]);
  if (!trainer) return { pkg, starts: [] as Date[] };
  const from = at(day, "00:00")!;
  const to = at(addDays(day, 1), "00:00")!;
  const busy = [
    ...(await busyFor(ctx.db, { slot: { trainerId } }, from, to)),
    ...(await busyFor(ctx.db, { memberId: ctx.actor.memberId }, from, to)),
  ];
  const notBefore = new Date(now.getTime() + RULES.pt.memberBookNoticeMins * MIN);
  return { pkg, starts: freeStarts(day, trainerHours(trainer.workHours, gym?.hours), trainer.sessionMins, busy, notBefore) };
}

/** A member books one free slot with their PT trainer. */
export async function memberBook(ctx: MemberCtx, startsAt: Date, now = new Date()) {
  const day = indiaDay(startsAt);
  const { pkg, starts } = await memberFreeSlots(ctx, day, now);
  if (!pkg) throw new PtError("You don't have PT sessions left. Ask at the desk about a PT package.");
  if (!starts.some((s) => s.getTime() === startsAt.getTime())) throw new PtError("That time was just taken. Pick another.");
  const left = (pkg.sessionsTotal ?? 0) - pkg.sessionsUsed - (await booked(ctx.db, pkg.id));
  if (left <= 0) throw new PtError("All your sessions are already booked.");
  const trainerId = packageTrainer(pkg)!;
  const trainer = await ctx.db.staff.findFirst({ where: { id: trainerId }, select: { sessionMins: true } });
  const slot = await ctx.db.trainerSlot.create({
    data: { gymId: ctx.actor.gymId, trainerId, startsAt, endsAt: new Date(startsAt.getTime() + (trainer?.sessionMins ?? 60) * MIN) },
  });
  await ctx.db.booking.create({ data: { gymId: ctx.actor.gymId, slotId: slot.id, memberId: ctx.actor.memberId, subscriptionId: pkg.id, bookedBy: "member" } });
  await ev(ctx, "pt.booked", ctx.actor.memberId, { sessions: 1, first: day, time: showTime(startsAt), trainerId, by: "member" });
  return { day, time: showTime(startsAt) };
}

// ─────────────── Changing a session ───────────────

const bookingInclude = { slot: true, member: { select: { id: true, name: true, trainerId: true } } } as const;

/** A booking staff may touch: the owner any; a trainer the ones in their slots or with their members. */
async function staffBooking(ctx: StaffCtx, bookingId: string) {
  const where: Prisma.BookingWhereInput =
    ctx.actor.role === "owner" ? { id: bookingId } : { id: bookingId, OR: [{ slot: { trainerId: ctx.actor.staffId } }, { member: memberScope(ctx.actor) }] };
  const b = await ctx.db.booking.findFirst({ where, include: bookingInclude });
  if (!b) throw new PtError("Session not found.");
  return b;
}

/** Done, no-show, or undo back to booked. */
export async function markSession(ctx: StaffCtx, bookingId: string, to: "attended" | "no_show" | "booked", now = new Date()) {
  if (!can(ctx.actor, "pt.markSession")) throw new PtError("You can't mark PT sessions.");
  const b = await staffBooking(ctx, bookingId);
  if (b.status === to) return b;
  if (b.status === "cancelled") throw new PtError("This session was cancelled.");
  if (to !== "booked" && b.slot.startsAt.getTime() - now.getTime() > RULES.pt.markEarlyMins * MIN) {
    throw new PtError(`This session starts ${showDay(b.slot.startsAt)} at ${showTime(b.slot.startsAt)}. Mark it once it begins.`);
  }
  const wasUsing = b.status === "attended" || b.status === "no_show";
  const willUse = to === "attended" || to === "no_show";
  // Only move the status if nobody changed it meanwhile.
  const r = await ctx.db.booking.updateMany({
    where: { id: b.id, status: b.status },
    data: { status: to, markedAt: to === "booked" ? null : now, markedBy: to === "booked" ? null : ctx.actor.userId },
  });
  if (!r.count) throw new PtError("Someone just changed this session. Refresh and try again.");
  if (b.subscriptionId && wasUsing !== willUse) {
    try {
      await spendSession(ctx.db, b.subscriptionId, willUse ? 1 : -1);
    } catch (e) {
      await ctx.db.booking.updateMany({ where: { id: b.id, status: to }, data: { status: b.status, markedAt: b.markedAt, markedBy: b.markedBy } });
      throw e;
    }
  }
  const when = `${showDay(b.slot.startsAt)} ${showTime(b.slot.startsAt)}`;
  await ev(ctx, to === "booked" ? "pt.session_reopened" : to === "attended" ? "pt.session_attended" : "pt.no_show", b.memberId, { bookingId: b.id, when });
  return { ...b, status: to };
}

/** Staff cancel any session that hasn't been marked; nothing is used. */
export async function cancelSession(ctx: StaffCtx, bookingId: string, reason: string | null, now = new Date()) {
  if (!can(ctx.actor, "pt.markSession")) throw new PtError("You can't cancel PT sessions.");
  const b = await staffBooking(ctx, bookingId);
  if (b.status !== "booked") throw new PtError(b.status === "cancelled" ? "Already cancelled." : "Undo the mark first.");
  await ctx.db.booking.update({ where: { id: b.id }, data: { status: "cancelled", markedAt: now, markedBy: ctx.actor.userId, note: reason?.slice(0, 200) || b.note } });
  await ev(ctx, "pt.cancelled", b.memberId, { bookingId: b.id, by: "staff", when: `${showDay(b.slot.startsAt)} ${showTime(b.slot.startsAt)}` });
}

/** Cancel every future session in a "repeat weekly" series from this one on. */
export async function cancelSeries(ctx: StaffCtx, bookingId: string, now = new Date()) {
  const b = await staffBooking(ctx, bookingId);
  if (!b.seriesId) return cancelSession(ctx, bookingId, null, now).then(() => 1);
  const r = await ctx.db.booking.updateMany({
    where: { seriesId: b.seriesId, status: "booked", slot: { startsAt: { gte: b.slot.startsAt } } },
    data: { status: "cancelled", markedAt: now, markedBy: ctx.actor.userId },
  });
  await ev(ctx, "pt.cancelled", b.memberId, { bookingId: b.id, by: "staff", series: true, count: r.count });
  return r.count;
}

/** A member cancels their own session, up to the notice window before it starts. */
export async function memberCancel(ctx: MemberCtx, bookingId: string, now = new Date()) {
  const b = await ctx.db.booking.findFirst({ where: { id: bookingId, memberId: ctx.actor.memberId }, include: { slot: true } });
  if (!b) throw new PtError("Session not found.");
  if (b.status !== "booked") throw new PtError("This session can't be cancelled now.");
  if (b.slot.startsAt.getTime() - now.getTime() < RULES.pt.memberCancelNoticeMins * MIN) {
    throw new PtError(`It's less than ${RULES.pt.memberCancelNoticeMins / 60} hours away. Message your trainer instead.`);
  }
  await ctx.db.booking.update({ where: { id: b.id }, data: { status: "cancelled", markedAt: now, markedBy: ctx.actor.userId } });
  await ev(ctx, "pt.cancelled", ctx.actor.memberId, { bookingId: b.id, by: "member", when: `${showDay(b.slot.startsAt)} ${showTime(b.slot.startsAt)}` });
}

export { DAYS };
