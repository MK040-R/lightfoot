import "server-only";
import { RULES } from "@/config/rules";
import type { Prisma } from "@/generated/prisma/client";
import { memberScope } from "@/lib/access";
import type { GymDb } from "@/lib/db/scoped";
import { addDays, dayOf, indiaDay } from "@/lib/members/dates";
import type { MemberCtx, StaffCtx } from "@/lib/memberships/service";
import { at, trainerHours } from "./slots";

export type SessionRow = {
  id: string;
  status: "booked" | "cancelled" | "attended" | "no_show";
  startsAt: Date;
  endsAt: Date;
  note: string | null;
  seriesId: string | null;
  bookedBy: string;
  member: { id: string; name: string; phone: string };
  trainer: { id: string; name: string };
  pkg: { name: string; used: number; total: number } | null;
};

/** Sessions a staff member may see: the owner all (or one trainer's), a trainer their own slots. */
function staffWhere(ctx: StaffCtx, trainerId?: string): Prisma.BookingWhereInput {
  if (ctx.actor.role === "trainer") return { slot: { trainerId: ctx.actor.staffId } };
  return trainerId ? { slot: { trainerId } } : {};
}

const sessionSelect = {
  id: true, status: true, note: true, seriesId: true, bookedBy: true,
  slot: { select: { startsAt: true, endsAt: true, trainer: { select: { id: true, name: true } } } },
  member: { select: { id: true, name: true, phone: true } },
  subscription: { select: { sessionsUsed: true, sessionsTotal: true, package: { select: { name: true } } } },
} as const;

type Raw = Prisma.BookingGetPayload<{ select: typeof sessionSelect }>;
const toRow = (b: Raw): SessionRow => ({
  id: b.id, status: b.status, note: b.note, seriesId: b.seriesId, bookedBy: b.bookedBy,
  startsAt: b.slot.startsAt, endsAt: b.slot.endsAt, member: b.member, trainer: b.slot.trainer,
  pkg: b.subscription?.sessionsTotal != null ? { name: b.subscription.package?.name ?? "PT", used: b.subscription.sessionsUsed, total: b.subscription.sessionsTotal } : null,
});

/** Sessions between two India days (from inclusive, to exclusive), oldest first. */
export async function sessionsBetween(ctx: StaffCtx, from: string, to: string, opts: { trainerId?: string; cancelled?: boolean } = {}) {
  const rows = await ctx.db.booking.findMany({
    where: {
      AND: [
        staffWhere(ctx, opts.trainerId),
        { slot: { startsAt: { gte: at(from, "00:00")!, lt: at(to, "00:00")! } } },
        opts.cancelled ? {} : { status: { not: "cancelled" } },
      ],
    },
    select: sessionSelect,
    orderBy: { slot: { startsAt: "asc" } },
  });
  return rows.map(toRow);
}

export type RosterRow = {
  memberId: string;
  name: string;
  phone: string;
  subscriptionId: string;
  pkgName: string;
  used: number;
  total: number;
  booked: number;
  endsOn: string;
  next: Date | null;
};

/**
 * PT members a trainer runs sessions for (the owner: everyone's), with what's booked.
 * Feeds My day's "Book these" and "Running low" lists and the booking form's member picker.
 */
export async function ptRoster(ctx: StaffCtx, now = new Date(), trainerId?: string): Promise<RosterRow[]> {
  const today = indiaDay(now);
  const mine = ctx.actor.role === "trainer" ? ctx.actor.staffId : trainerId;
  const subs = await ctx.db.subscription.findMany({
    where: {
      packageId: { not: null }, sessionsTotal: { not: null }, status: { in: ["active", "paused"] }, endsOn: { gte: new Date(today + "T00:00:00Z") },
      member: { status: { notIn: ["closed", "gone"] } },
      ...(mine ? { OR: [{ trainerId: mine }, { trainerId: null, member: { trainerId: mine } }] } : {}),
    },
    select: {
      id: true, sessionsUsed: true, sessionsTotal: true, endsOn: true, startsOn: true,
      package: { select: { name: true } },
      member: { select: { id: true, name: true, phone: true } },
      bookings: { where: { status: "booked" }, select: { slot: { select: { startsAt: true } } }, orderBy: { slot: { startsAt: "asc" } } },
    },
    orderBy: { endsOn: "asc" },
  });
  const seen = new Set<string>();
  const out: RosterRow[] = [];
  for (const s of subs) {
    if (s.sessionsUsed >= (s.sessionsTotal ?? 0) || seen.has(s.member.id)) continue; // one live package per member
    seen.add(s.member.id);
    const upcoming = s.bookings.map((b) => b.slot.startsAt).filter((d) => d >= now);
    out.push({
      memberId: s.member.id, name: s.member.name, phone: s.member.phone, subscriptionId: s.id, pkgName: s.package?.name ?? "PT",
      used: s.sessionsUsed, total: s.sessionsTotal ?? 0, booked: s.bookings.length, endsOn: dayOf(s.endsOn), next: upcoming[0] ?? null,
    });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

/** Roster rows with nothing booked in the next few days. */
export function needsBooking(rows: RosterRow[], now: Date) {
  const horizon = now.getTime() + RULES.pt.needsBookingDays * 86_400_000;
  return rows.filter((r) => r.total - r.used - r.booked > 0 && (!r.next || r.next.getTime() > horizon));
}

/** Roster rows about to run out: few sessions left, or the package ends within a week. */
export function runningLow(rows: RosterRow[], today: string) {
  return rows.filter((r) => r.total - r.used <= RULES.pt.lowSessionsLeft || r.endsOn <= addDays(today, 7));
}

/** Trainers for the owner's filter and hours editor. */
export async function ptTrainers(db: GymDb) {
  const [rows, gym] = await Promise.all([
    db.staff.findMany({ where: { active: true }, select: { id: true, name: true, role: true, workHours: true, sessionMins: true }, orderBy: { name: "asc" } }),
    db.gym.findFirst({ select: { hours: true } }),
  ]);
  return rows.map((t) => ({ ...t, hours: trainerHours(t.workHours, gym?.hours), ownHours: Object.keys((t.workHours ?? {}) as object).length > 0 }));
}

/** Member side: their package, trainer and sessions. */
export async function memberPt(ctx: MemberCtx, now = new Date()) {
  const today = indiaDay(now);
  const [pkgs, sessions] = await Promise.all([
    ctx.db.subscription.findMany({
      where: { memberId: ctx.actor.memberId, packageId: { not: null }, sessionsTotal: { not: null }, status: { in: ["active", "paused"] }, endsOn: { gte: new Date(today + "T00:00:00Z") } },
      select: {
        id: true, sessionsUsed: true, sessionsTotal: true, startsOn: true, endsOn: true, package: { select: { name: true } },
        trainer: { select: { name: true } }, member: { select: { trainer: { select: { name: true } } } },
        _count: { select: { bookings: { where: { status: "booked" } } } },
      },
      orderBy: { startsOn: "asc" },
    }),
    ctx.db.booking.findMany({
      where: { memberId: ctx.actor.memberId, slot: { startsAt: { gte: at(addDays(today, -30), "00:00")! } } },
      select: { id: true, status: true, slot: { select: { startsAt: true, endsAt: true, trainer: { select: { name: true } } } } },
      orderBy: { slot: { startsAt: "asc" } },
    }),
  ]);
  const pkg = pkgs.find((p) => p.sessionsUsed < (p.sessionsTotal ?? 0)) ?? null;
  return {
    pkg: pkg && {
      id: pkg.id, name: pkg.package?.name ?? "PT", used: pkg.sessionsUsed, total: pkg.sessionsTotal ?? 0, booked: pkg._count.bookings,
      startsOn: dayOf(pkg.startsOn), endsOn: dayOf(pkg.endsOn), trainer: pkg.trainer?.name ?? pkg.member.trainer?.name ?? null,
    },
    upcoming: sessions.filter((s) => s.status === "booked" && s.slot.endsAt >= now),
    past: sessions.filter((s) => s.status !== "booked" || s.slot.endsAt < now).reverse().slice(0, 10),
  };
}

/** Upcoming sessions for one member, for their profile (staff side). */
export async function memberSessions(ctx: StaffCtx, memberId: string, now = new Date()) {
  const rows = await ctx.db.booking.findMany({
    where: { memberId, member: memberScope(ctx.actor), status: { not: "cancelled" }, slot: { endsAt: { gte: at(addDays(indiaDay(now), -14), "00:00")! } } },
    select: sessionSelect,
    orderBy: { slot: { startsAt: "asc" } },
    take: 20,
  });
  return rows.map(toRow);
}
