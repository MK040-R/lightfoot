import "server-only";
import { can, memberScope, type Actor } from "@/lib/access";
import type { GymDb } from "@/lib/db/scoped";
import { recordEvent } from "@/lib/events";

/**
 * Check-in rewards (decided 8 Dec 2026: the gym picks and funds rewards, never cash).
 * Points live in the points ledger: +1 per check-in day, minus the cost when a member asks for a
 * reward, plus it back if the request is cancelled. The balance is always the ledger's sum.
 */
export class RewardError extends Error {}

type Ctx = { actor: Actor; db: GymDb };
type StaffCtx = { actor: Extract<Actor, { kind: "staff" }>; db: GymDb };
type MemberCtx = { actor: Extract<Actor, { kind: "member" }>; db: GymDb };

export type RewardInput = { name: string; cost: number; description?: string | null; stock?: number | null };

export const REWARD_LIMITS = { nameMax: 60, costMax: 100000, stockMax: 100000, openPerMember: 3 } as const;

function clean(s: string | null | undefined, max = 200) {
  const t = (s ?? "").replace(/\s+/g, " ").trim().slice(0, max);
  return t || null;
}

function check(i: RewardInput) {
  const name = clean(i.name, REWARD_LIMITS.nameMax);
  if (!name || name.length < 2) throw new RewardError("Give the reward a name, e.g. Protein shake.");
  if (!Number.isInteger(i.cost) || i.cost < 1 || i.cost > REWARD_LIMITS.costMax) throw new RewardError("Points must be a whole number from 1.");
  const stock = i.stock ?? null;
  if (stock !== null && (!Number.isInteger(stock) || stock < 0 || stock > REWARD_LIMITS.stockMax)) throw new RewardError("How many left must be 0 or more, or blank for no limit.");
  return { name, cost: i.cost, description: clean(i.description), stock };
}

function mustManage(ctx: Ctx) {
  if (!can(ctx.actor, "rewards.manage")) throw new RewardError("Only the owner sets up rewards.");
}

export async function saveReward(ctx: StaffCtx, input: RewardInput, id?: string | null) {
  mustManage(ctx);
  const data = check(input);
  if (id) {
    const r = await ctx.db.reward.updateMany({ where: { id }, data });
    if (!r.count) throw new RewardError("Reward not found.");
    await recordEvent(ctx.db, ctx.actor.gymId, { type: "reward.updated", subjectType: "reward", subjectId: id, actorId: ctx.actor.userId, data: { name: data.name, cost: data.cost } });
    return ctx.db.reward.findFirstOrThrow({ where: { id } });
  }
  const r = await ctx.db.reward.create({ data: { ...data, gymId: ctx.actor.gymId } });
  await recordEvent(ctx.db, ctx.actor.gymId, { type: "reward.created", subjectType: "reward", subjectId: r.id, actorId: ctx.actor.userId, data: { name: r.name, cost: r.cost } });
  return r;
}

/** Add several at once (the setup guide's starter list). */
export async function addRewards(ctx: StaffCtx, items: RewardInput[]) {
  mustManage(ctx);
  if (!items.length) throw new RewardError("Tick at least one reward.");
  if (items.length > 12) throw new RewardError("At most 12 at a time.");
  items.forEach(check);
  for (const i of items) await saveReward(ctx, i);
  return items.length;
}

export async function setRewardActive(ctx: StaffCtx, id: string, active: boolean) {
  mustManage(ctx);
  const r = await ctx.db.reward.updateMany({ where: { id }, data: { active } });
  if (!r.count) throw new RewardError("Reward not found.");
  await recordEvent(ctx.db, ctx.actor.gymId, { type: active ? "reward.on" : "reward.off", subjectType: "reward", subjectId: id, actorId: ctx.actor.userId });
}

export function listRewards(ctx: Ctx, activeOnly = false) {
  return ctx.db.reward.findMany({ where: activeOnly ? { active: true } : {}, orderBy: [{ active: "desc" }, { cost: "asc" }, { name: "asc" }] });
}

export async function pointsBalance(ctx: Ctx, memberId: string): Promise<number> {
  const s = await ctx.db.pointsEntry.aggregate({ where: { memberId }, _sum: { points: true } });
  return s._sum.points ?? 0;
}

/**
 * A member asks for a reward. Points come off straight away, so they can't be spent twice; the
 * request waits for staff to hand it over. Concurrency: the deduction is written first and the
 * balance checked after, so two requests racing for the last points both see the true sum and
 * the one that overdraws is undone.
 */
export async function requestReward(ctx: MemberCtx, rewardId: string) {
  const memberId = ctx.actor.memberId;
  const reward = await ctx.db.reward.findFirst({ where: { id: rewardId, active: true } });
  if (!reward) throw new RewardError("That reward isn't available any more.");
  const open = await ctx.db.redemption.count({ where: { memberId, status: "requested" } });
  if (open >= REWARD_LIMITS.openPerMember) throw new RewardError(`You have ${open} rewards waiting to be collected. Collect those first.`);
  if ((await pointsBalance(ctx, memberId)) < reward.cost) throw new RewardError(`You need ${reward.cost} points for this.`);

  if (reward.stock !== null) {
    const took = await ctx.db.reward.updateMany({ where: { id: reward.id, stock: { gt: 0 } }, data: { stock: { decrement: 1 } } });
    if (!took.count) throw new RewardError("Sorry, that one has run out.");
  }
  const red = await ctx.db.redemption.create({ data: { gymId: ctx.actor.gymId, memberId, rewardId: reward.id, points: reward.cost } });
  await ctx.db.pointsEntry.create({ data: { gymId: ctx.actor.gymId, memberId, points: -reward.cost, reason: `reward:${red.id}` } });
  if ((await pointsBalance(ctx, memberId)) < 0) {
    await ctx.db.pointsEntry.deleteMany({ where: { memberId, reason: `reward:${red.id}` } });
    await ctx.db.redemption.deleteMany({ where: { id: red.id } });
    if (reward.stock !== null) await ctx.db.reward.updateMany({ where: { id: reward.id }, data: { stock: { increment: 1 } } });
    throw new RewardError(`You need ${reward.cost} points for this.`);
  }
  await recordEvent(ctx.db, ctx.actor.gymId, { type: "reward.requested", subjectType: "member", subjectId: memberId, actorId: ctx.actor.userId, data: { rewardId: reward.id, redemptionId: red.id, points: reward.cost } });
  return red;
}

async function openRequest(ctx: Ctx, id: string) {
  const scope = ctx.actor.kind === "staff" ? { member: memberScope(ctx.actor) } : { memberId: ctx.actor.memberId };
  const r = await ctx.db.redemption.findFirst({ where: { id, ...scope }, include: { reward: true } });
  if (!r) throw new RewardError("Request not found.");
  if (r.status !== "requested") throw new RewardError(r.status === "given" ? "Already handed over." : "Already cancelled.");
  return r;
}

/** Staff hand the reward over at the desk. */
export async function handOver(ctx: StaffCtx, id: string, now = new Date()) {
  if (!can(ctx.actor, "rewards.handOver")) throw new RewardError("Not allowed.");
  const r = await openRequest(ctx, id);
  const done = await ctx.db.redemption.updateMany({ where: { id, status: "requested" }, data: { status: "given", handledBy: ctx.actor.userId, handledAt: now } });
  if (!done.count) throw new RewardError("Already handled.");
  await recordEvent(ctx.db, ctx.actor.gymId, { type: "reward.given", subjectType: "member", subjectId: r.memberId, actorId: ctx.actor.userId, data: { redemptionId: id, reward: r.reward.name } });
}

/** The member changes their mind, or staff can't give it: the points go back. */
export async function cancelRequest(ctx: Ctx, id: string, now = new Date()) {
  if (ctx.actor.kind === "staff" && !can(ctx.actor, "rewards.handOver")) throw new RewardError("Not allowed.");
  const r = await openRequest(ctx, id);
  const done = await ctx.db.redemption.updateMany({ where: { id, status: "requested" }, data: { status: "cancelled", handledBy: ctx.actor.userId, handledAt: now } });
  if (!done.count) throw new RewardError("Already handled.");
  await ctx.db.pointsEntry.create({ data: { gymId: ctx.actor.gymId, memberId: r.memberId, points: r.points, reason: `reward_refund:${id}` } });
  if (r.reward.stock !== null) await ctx.db.reward.updateMany({ where: { id: r.rewardId }, data: { stock: { increment: 1 } } });
  await recordEvent(ctx.db, ctx.actor.gymId, { type: "reward.cancelled", subjectType: "member", subjectId: r.memberId, actorId: ctx.actor.userId, data: { redemptionId: id, by: ctx.actor.kind } });
}

/** Requests waiting at the desk: all of them for the owner, their own members' for a trainer. */
export function waitingRequests(ctx: StaffCtx) {
  return ctx.db.redemption.findMany({
    where: { status: "requested", member: memberScope(ctx.actor) },
    orderBy: { at: "asc" },
    take: 100,
    include: { reward: { select: { name: true } }, member: { select: { id: true, name: true, memberNo: true } } },
  });
}

export function myRequests(ctx: MemberCtx) {
  return ctx.db.redemption.findMany({ where: { memberId: ctx.actor.memberId }, orderBy: { at: "desc" }, take: 20, include: { reward: { select: { name: true } } } });
}

/** Points-to-go text for a member looking at a reward they can't afford yet. */
export function pointsToGo(balance: number, cost: number) {
  const short = cost - balance;
  return short <= 0 ? null : `${short} more check-in${short === 1 ? "" : "s"}`;
}
