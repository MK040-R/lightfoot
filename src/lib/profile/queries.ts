import "server-only";
import { RULES } from "@/config/rules";
import { memberScope, type Actor } from "@/lib/access";
import type { GymDb } from "@/lib/db/scoped";
import { memberAttendance } from "@/lib/attendance/service";
import { latestIntake } from "@/lib/intake/read";
import { addDays, dayOf, indiaDay } from "@/lib/members/dates";
import { readEmergency } from "./identity";
import { photoUrl } from "./photo";

type Ctx = { actor: Actor; db: GymDb };

/**
 * Everything the member profile shows beyond W1's lead and follow-up data: identity, health,
 * membership (read-only until payments lands), attendance, movement (placeholder for the movement
 * engine's reports), risk flags. Null if the actor can't see the member.
 */
export async function profileSections(ctx: Ctx, memberId: string, now = new Date()) {
  const m = await ctx.db.member.findFirst({
    where: { AND: [{ id: memberId }, memberScope(ctx.actor)] },
    select: { id: true, name: true, photoPath: true, dateOfBirth: true, gender: true, emergency: true, status: true, track: true },
  });
  if (!m) return null;
  const today = indiaDay(now);
  const [intake, consents, subscription, attendance, lastTest, riskFlags, photo] = await Promise.all([
    latestIntake(ctx, memberId),
    ctx.db.consent.findMany({ where: { memberId }, orderBy: { givenAt: "desc" }, select: { id: true, kind: true, granted: true, wordingVersion: true, givenVia: true, givenAt: true } }),
    ctx.db.subscription.findFirst({
      where: { memberId },
      orderBy: { endsOn: "desc" },
      select: { id: true, startsOn: true, endsOn: true, status: true, sessionsTotal: true, sessionsUsed: true, plan: { select: { name: true } }, package: { select: { name: true } } },
    }),
    memberAttendance(ctx, memberId, now),
    ctx.db.testSession.findFirst({ where: { memberId, status: "completed" }, orderBy: { completedAt: "desc" }, select: { completedAt: true, kind: true } }),
    ctx.db.riskFlag.findMany({ where: { memberId, clearedOn: null }, orderBy: { raisedOn: "desc" }, select: { id: true, rule: true, raisedOn: true } }),
    photoUrl(m.photoPath),
  ]);
  // Consents: the latest answer per kind.
  const latestConsent = [...new Map(consents.map((c) => [c.kind, c] as const)).values()];
  const lastTestDay = lastTest?.completedAt ? indiaDay(lastTest.completedAt) : null;
  return {
    identity: {
      photoUrl: photo,
      hasPhoto: Boolean(m.photoPath),
      dateOfBirth: m.dateOfBirth ? dayOf(m.dateOfBirth) : null,
      gender: m.gender,
      emergency: readEmergency(m.emergency),
    },
    intake,
    consents: latestConsent,
    subscription,
    attendance,
    movement: {
      lastTestDay,
      retestDue: lastTestDay ? addDays(lastTestDay, RULES.retest.everyDays) : null,
    },
    riskFlags,
    today,
  };
}
