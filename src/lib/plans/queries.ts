import "server-only";
import { memberScope } from "@/lib/access";
import type { StaffCtx } from "@/lib/memberships/service";
import { countItems, readContent } from "./content";
import { canEditTemplate, visibleTemplates } from "./service";

/** Plans a staff member can see, with author, size and how many members are on each now. */
export async function listTemplates(ctx: StaffCtx, archived = false) {
  const rows = await ctx.db.planTemplate.findMany({
    where: { AND: [visibleTemplates(ctx), { archived }] },
    select: {
      id: true, name: true, goal: true, level: true, sharing: true, sharedWith: true, authorId: true, updatedAt: true, content: true,
      author: { select: { name: true } },
    },
    orderBy: { updatedAt: "desc" },
  });
  const onPlan = await ctx.db.planVersion.groupBy({
    by: ["templateId"],
    where: { templateId: { in: rows.map((r) => r.id) }, status: "approved", plan: { member: memberScope(ctx.actor) } },
    _count: { _all: true },
  });
  const count = new Map(onPlan.map((g) => [g.templateId, g._count._all]));
  return rows.map((r) => {
    const c = readContent(r.content);
    return {
      id: r.id, name: r.name, goal: r.goal, level: r.level, sharing: r.sharing, sharedCount: r.sharedWith.length, updatedAt: r.updatedAt,
      author: r.author.name, mine: r.authorId === ctx.actor.staffId, editable: canEditTemplate(ctx, r),
      days: c.days.length, exercises: countItems(c), members: count.get(r.id) ?? 0,
    };
  });
}

export async function getTemplate(ctx: StaffCtx, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const t = await ctx.db.planTemplate.findFirst({ where: { AND: [{ id }, visibleTemplates(ctx)] }, include: { author: { select: { name: true } } } });
  if (!t) return null;
  const members = await ctx.db.planVersion.findMany({
    where: { templateId: t.id, status: "approved", plan: { member: memberScope(ctx.actor) } },
    select: { approvedAt: true, plan: { select: { member: { select: { id: true, name: true } } } } },
    orderBy: { approvedAt: "desc" },
  });
  return { ...t, content: readContent(t.content), editable: canEditTemplate(ctx, t), members: members.map((m) => ({ ...m.plan.member, since: m.approvedAt })) };
}

/** Members this staff member can give a plan to, with the plan they're on now. */
export async function assignableMembers(ctx: StaffCtx) {
  const rows = await ctx.db.member.findMany({
    where: { AND: [memberScope(ctx.actor), { status: { in: ["trial", "active", "at_risk", "paused", "lapsed"] } }] },
    select: {
      id: true, name: true, status: true, track: true,
      workoutPlans: { select: { versions: { where: { status: "approved" }, select: { content: true }, take: 1 } }, orderBy: { createdAt: "desc" }, take: 1 },
    },
    orderBy: { name: "asc" },
  });
  return rows.map((m) => {
    const v = m.workoutPlans[0]?.versions[0];
    return { id: m.id, name: m.name, status: m.status, track: m.track, currentPlan: v ? ((v.content as { name?: string }).name ?? "Workout plan") : null };
  });
}

/** Other active trainers in the gym, for "share with". */
export async function shareTargets(ctx: StaffCtx) {
  return ctx.db.staff.findMany({ where: { active: true, id: { not: ctx.actor.staffId } }, select: { id: true, name: true, role: true }, orderBy: { name: "asc" } });
}

export async function gymItemKeys(ctx: StaffCtx) {
  return (await ctx.db.gymEquipment.findMany({ select: { equipmentKey: true } })).map((e) => e.equipmentKey);
}

/** Workouts a member logged lately (staff side: their profile). */
export async function recentWorkouts(ctx: StaffCtx, memberId: string, take = 5) {
  return ctx.db.sessionLog.findMany({
    where: { memberId, member: memberScope(ctx.actor) },
    select: { id: true, date: true, location: true, exercisesDone: true },
    orderBy: { date: "desc" },
    take,
  });
}
