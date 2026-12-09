import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { GOALS } from "@/lib/intake/catalogue";
import { can, memberScope } from "@/lib/access";
import type { GymDb } from "@/lib/db/scoped";
import { recordEvent } from "@/lib/events";
import { dateOnly, indiaDay } from "@/lib/members/dates";
import type { MemberCtx, StaffCtx } from "@/lib/memberships/service";
import { LEVELS, contentSchema, countItems, knownRef, readContent, type PlanContent } from "./content";

/**
 * Trainer workout plans (plan_templates) and what members get (workout_plans + plan_versions).
 * Who sees a plan: its author, the owner, and the trainers it's shared with ("gym" = all).
 * Who edits it: its author and the owner. Anyone who sees it can copy it and change the copy.
 * Assigning copies the content into the member's next PlanVersion (approved), retiring the old one.
 */
export class PlanError extends Error {}

export type Sharing = "private" | "gym" | "some";

function ev(ctx: StaffCtx | MemberCtx, type: string, subjectType: string, subjectId: string, data: Record<string, string | number | boolean | null> = {}) {
  return recordEvent(ctx.db, ctx.actor.gymId, { type, subjectType, subjectId, actorId: ctx.actor.userId, data });
}

/** Plans a staff member can see. */
export function visibleTemplates(ctx: StaffCtx): Prisma.PlanTemplateWhereInput {
  if (ctx.actor.role === "owner") return {};
  const me = ctx.actor.staffId;
  return { OR: [{ authorId: me }, { sharing: "gym" }, { sharing: "some", sharedWith: { has: me } }] };
}

async function findVisible(ctx: StaffCtx, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new PlanError("Plan not found.");
  const t = await ctx.db.planTemplate.findFirst({ where: { AND: [{ id }, visibleTemplates(ctx)] } });
  if (!t) throw new PlanError("Plan not found.");
  return t;
}

export function canEditTemplate(ctx: StaffCtx, t: { authorId: string }): boolean {
  return ctx.actor.role === "owner" || t.authorId === ctx.actor.staffId;
}

export type TemplateInput = {
  name: string;
  goal: string | null;
  level: string;
  notes: string | null;
  content: unknown;
  sharing: Sharing;
  sharedWith: string[];
};

async function clean(ctx: StaffCtx, input: TemplateInput) {
  const name = input.name.trim().slice(0, 80);
  if (name.length < 2) throw new PlanError("Give the plan a name, e.g. Beginner full body, 3 days.");
  if (input.goal && !GOALS.some((g) => g.key === input.goal)) throw new PlanError("Pick a goal from the list.");
  if (!LEVELS.some((l) => l.key === input.level)) throw new PlanError("Pick a level.");
  if (!["private", "gym", "some"].includes(input.sharing)) throw new PlanError("Pick who can see it.");
  const parsed = contentSchema.safeParse(input.content);
  if (!parsed.success) throw new PlanError(parsed.error.issues[0]?.message ?? "Check the exercises.");
  const bad = parsed.data.days.flatMap((d) => d.items).find((i) => !knownRef(i.ref));
  if (bad) throw new PlanError(`${bad.name} isn't in the exercise list any more. Remove it or add it as your own.`);
  let sharedWith: string[] = [];
  if (input.sharing === "some") {
    const ids = [...new Set(input.sharedWith)].filter((id) => /^[0-9a-f-]{36}$/i.test(id));
    const staff = await ctx.db.staff.findMany({ where: { id: { in: ids }, active: true }, select: { id: true } });
    sharedWith = staff.map((s) => s.id);
    if (!sharedWith.length) throw new PlanError("Pick at least one trainer to share with, or choose Only me.");
  }
  return { name, goal: input.goal || null, level: input.level, notes: input.notes?.trim().slice(0, 500) || null, content: parsed.data, sharing: input.sharing, sharedWith };
}

/** Create (id null) or update a plan. */
export async function saveTemplate(ctx: StaffCtx, id: string | null, input: TemplateInput) {
  if (!can(ctx.actor, "plans.build")) throw new PlanError("You can't build plans.");
  const data = await clean(ctx, input);
  if (!id) {
    const t = await ctx.db.planTemplate.create({ data: { ...data, gymId: ctx.actor.gymId, authorId: ctx.actor.staffId } });
    await ev(ctx, "plan.created", "plan_template", t.id, { name: t.name, exercises: countItems(data.content) });
    return t;
  }
  const t = await findVisible(ctx, id);
  if (!canEditTemplate(ctx, t)) throw new PlanError("Only the trainer who made this plan can change it. Make a copy instead.");
  const saved = await ctx.db.planTemplate.update({ where: { id: t.id }, data });
  await ev(ctx, "plan.updated", "plan_template", t.id, { name: saved.name });
  return saved;
}

/** A private copy of any plan you can see, to change as you like. */
export async function copyTemplate(ctx: StaffCtx, id: string) {
  if (!can(ctx.actor, "plans.build")) throw new PlanError("You can't build plans.");
  const t = await findVisible(ctx, id);
  const copy = await ctx.db.planTemplate.create({
    data: {
      gymId: ctx.actor.gymId, authorId: ctx.actor.staffId, name: `${t.name} (copy)`.slice(0, 80), goal: t.goal, level: t.level, notes: t.notes,
      content: t.content as Prisma.InputJsonValue, sharing: "private", copiedFrom: t.id,
    },
  });
  await ev(ctx, "plan.copied", "plan_template", copy.id, { from: t.id, name: t.name });
  return copy;
}

/** Archive (hide) a plan. Members already on it keep their copy. */
export async function archiveTemplate(ctx: StaffCtx, id: string, archived = true) {
  const t = await findVisible(ctx, id);
  if (!canEditTemplate(ctx, t)) throw new PlanError("Only the trainer who made this plan can archive it.");
  await ctx.db.planTemplate.update({ where: { id: t.id }, data: { archived } });
  await ev(ctx, archived ? "plan.archived" : "plan.restored", "plan_template", t.id, { name: t.name });
}

/** Put content in front of one member as their current plan. */
async function giveMember(ctx: StaffCtx, memberId: string, content: PlanContent, meta: { templateId: string | null; name: string; notes: string | null }) {
  const plan =
    (await ctx.db.workoutPlan.findFirst({ where: { memberId }, orderBy: { createdAt: "desc" } })) ??
    (await ctx.db.workoutPlan.create({ data: { gymId: ctx.actor.gymId, memberId } }));
  const last = await ctx.db.planVersion.findFirst({ where: { planId: plan.id }, orderBy: { version: "desc" }, select: { version: true } });
  await ctx.db.planVersion.updateMany({ where: { planId: plan.id, status: "approved" }, data: { status: "retired" } });
  return ctx.db.planVersion.create({
    data: {
      gymId: ctx.actor.gymId, planId: plan.id, version: (last?.version ?? 0) + 1, templateId: meta.templateId,
      content: { ...content, name: meta.name, notes: meta.notes } as Prisma.InputJsonValue,
      status: "approved", approvedBy: ctx.actor.userId, approvedAt: new Date(),
    },
  });
}

/**
 * Give a plan to members. Trainers can only give it to their own members; anyone else in the
 * list is skipped and counted. Returns how many got it.
 */
export async function assignTemplate(ctx: StaffCtx, id: string, memberIds: string[]) {
  if (!can(ctx.actor, "plans.assign")) throw new PlanError("You can't give plans to members.");
  const t = await findVisible(ctx, id);
  if (t.archived) throw new PlanError("This plan is archived. Restore it first.");
  const ids = [...new Set(memberIds)].filter((m) => /^[0-9a-f-]{36}$/i.test(m)).slice(0, 200);
  if (!ids.length) throw new PlanError("Pick at least one member.");
  const members = await ctx.db.member.findMany({
    where: { AND: [{ id: { in: ids } }, memberScope(ctx.actor), { status: { notIn: ["closed", "gone"] } }] },
    select: { id: true },
  });
  const content = readContent(t.content);
  for (const m of members) {
    await giveMember(ctx, m.id, content, { templateId: t.id, name: t.name, notes: t.notes });
    await ev(ctx, "plan.assigned", "member", m.id, { plan: t.name, templateId: t.id });
  }
  return { given: members.length, skipped: ids.length - members.length };
}

/** Take a member off their plan (nothing replaces it). */
export async function removeMemberPlan(ctx: StaffCtx, memberId: string) {
  if (!can(ctx.actor, "plans.assign")) throw new PlanError("You can't change members' plans.");
  const m = await ctx.db.member.findFirst({ where: { AND: [{ id: memberId }, memberScope(ctx.actor)] }, select: { id: true } });
  if (!m) throw new PlanError("Member not found.");
  const r = await ctx.db.planVersion.updateMany({ where: { status: "approved", plan: { memberId } }, data: { status: "retired" } });
  if (r.count) await ev(ctx, "plan.removed", "member", memberId);
}

/** A member's current plan, or null. */
export async function currentPlan(db: GymDb, memberId: string) {
  const v = await db.planVersion.findFirst({
    where: { status: "approved", plan: { memberId } },
    orderBy: { approvedAt: "desc" },
    select: { id: true, version: true, approvedAt: true, approvedBy: true, content: true, templateId: true },
  });
  if (!v) return null;
  const raw = v.content as { name?: string; notes?: string | null };
  return { ...v, name: raw.name ?? "Workout plan", notes: raw.notes ?? null, plan: readContent(v.content) };
}

/** A member ticks off a workout from their plan. One log per plan day per India day. */
export async function logWorkout(ctx: MemberCtx, input: { dayIndex: number; done: number[]; location: "gym" | "home" }, now = new Date()) {
  const cur = await currentPlan(ctx.db, ctx.actor.memberId);
  if (!cur) throw new PlanError("You don't have a plan yet. Your trainer will set one up.");
  const day = cur.plan.days[input.dayIndex];
  if (!day) throw new PlanError("Pick a day from your plan.");
  const done = [...new Set(input.done)].filter((i) => Number.isInteger(i) && i >= 0 && i < day.items.length).sort((a, b) => a - b);
  if (!done.length) throw new PlanError("Tick at least one exercise you did.");
  const today = dateOnly(indiaDay(now));
  const exercisesDone = { day: input.dayIndex, dayName: day.name, items: done.map((i) => ({ i, ref: day.items[i]!.ref, name: day.items[i]!.name })) };
  const existing = await ctx.db.sessionLog.findFirst({
    where: { memberId: ctx.actor.memberId, planVersionId: cur.id, date: today, exercisesDone: { path: ["day"], equals: input.dayIndex } },
  });
  if (existing) {
    await ctx.db.sessionLog.update({ where: { id: existing.id }, data: { exercisesDone, location: input.location } });
  } else {
    await ctx.db.sessionLog.create({
      data: { gymId: ctx.actor.gymId, memberId: ctx.actor.memberId, planVersionId: cur.id, date: today, location: input.location, exercisesDone },
    });
    await ev(ctx, "plan.workout_logged", "member", ctx.actor.memberId, { day: day.name, done: done.length, of: day.items.length, location: input.location });
  }
  return { done: done.length, of: day.items.length, dayName: day.name };
}
