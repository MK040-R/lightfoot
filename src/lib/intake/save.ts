import "server-only";
import type { Goal } from "@/generated/prisma/enums";
import { memberScope, type Actor } from "@/lib/access";
import type { GymDb } from "@/lib/db/scoped";
import { recordEvent } from "@/lib/events";
import { RULES_VERSION } from "@/config/rules";
import { CONSENT_WORDING, type ConsentKind } from "@/lib/consent/wording";
import { intakeInputSchema, type IntakeInput } from "./schema";
import { healthScreen } from "./screen";

export class IntakeError extends Error {}

/**
 * Save an intake (height, weight, goal, health answers), work out the health screen, and record
 * the consent the form showed. Each save is a new row: the latest intake is the current one.
 * Called by the member on their own phone (via "self") and by a trainer or owner on theirs
 * (via "trainer"); who may write for which member comes from memberScope.
 */
export async function saveIntake(ctx: { actor: Actor; db: GymDb }, memberId: string, raw: unknown) {
  const parsed = intakeInputSchema.safeParse(raw);
  if (!parsed.success) throw new IntakeError(parsed.error.issues[0]?.message ?? "Check your answers");
  const input: IntakeInput = parsed.data;
  const via = ctx.actor.kind === "member" ? "self" : "trainer";

  const member = await ctx.db.member.findFirst({ where: { AND: [{ id: memberId }, memberScope(ctx.actor)] }, select: { id: true } });
  if (!member) throw new IntakeError("Member not found");

  const keys = input.conditions.map((c) => c.key);
  const { level, redReasons } = healthScreen(keys);

  const intake = await ctx.db.intake.create({
    data: {
      gymId: ctx.actor.gymId, // the fence stamps this too; the types want it said
      memberId,
      heightCm: input.heightCm,
      weightKg: input.weightKg,
      goal: input.goal as Goal,
      goalNote: input.goal === "event_prep" ? input.goalNote || null : null,
      conditions: input.conditions,
      screen: level,
      rulesVersion: RULES_VERSION,
      givenVia: via,
    },
  });

  // Consent: store once per wording version. data_health is the tick; test_recording is the
  // notice line shown with it (no tick, decided 8 Dec 2026), recorded as shown and accepted.
  for (const kind of ["data_health", "test_recording"] as ConsentKind[]) {
    const wordingVersion = CONSENT_WORDING[kind].version;
    const has = await ctx.db.consent.findFirst({ where: { memberId, kind, wordingVersion, granted: true }, select: { id: true } });
    if (!has) await ctx.db.consent.create({ data: { gymId: ctx.actor.gymId, memberId, kind, granted: true, wordingVersion, givenVia: via } });
  }

  await recordEvent(ctx.db, ctx.actor.gymId, {
    type: "intake.recorded",
    subjectType: "member",
    subjectId: memberId,
    actorId: ctx.actor.userId,
    data: { intakeId: intake.id, screen: level, via, rulesVersion: RULES_VERSION, ...(redReasons.length ? { redReasons } : {}) },
  });
  return { intakeId: intake.id, screen: level };
}
