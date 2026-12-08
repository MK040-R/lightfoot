import "server-only";
import { can, memberOwnedScope, memberScope, type Actor } from "@/lib/access";
import { normalizeIndianPhone } from "@/lib/auth/phone";
import type { GymDb } from "@/lib/db/scoped";
import { recordEvent } from "@/lib/events";
import { atIndiaTime, dateOnly, indiaDay, isDay } from "./dates";
import { AUTO_KINDS, LEAD_KINDS, TRIAL_KINDS, canDo, defaultTrialEnd, leadFollowUps, trialFollowUps } from "./lifecycle";

/**
 * Leads and members: every change a trainer or owner makes from the Leads and Members screens.
 * Each function checks who may do it (lib/access), works through the gym-scoped client, and
 * writes one event (design rules 1, 3 and 8).
 */
export class MemberActionError extends Error {}

type StaffActor = Extract<Actor, { kind: "staff" }>;
export type StaffCtx = { actor: StaffActor; db: GymDb };

const NOT_FOUND = "Member not found, or not assigned to you.";

async function visibleMember(ctx: StaffCtx, memberId: string) {
  const m = await ctx.db.member.findFirst({ where: { AND: [{ id: memberId }, memberScope(ctx.actor)] } });
  if (!m) throw new MemberActionError(NOT_FOUND);
  return m;
}

function event(ctx: StaffCtx, type: string, memberId: string, data?: Record<string, string | number | boolean | null>) {
  return recordEvent(ctx.db, ctx.actor.gymId, { type, subjectType: "member", subjectId: memberId, actorId: ctx.actor.userId, data: data ?? {} });
}

async function phoneOrThrow(ctx: StaffCtx, raw: string, exceptId?: string) {
  const phone = normalizeIndianPhone(raw);
  if (!phone) throw new MemberActionError("Enter a 10-digit Indian mobile number.");
  const dup = await ctx.db.member.findFirst({ where: { phone, ...(exceptId ? { NOT: { id: exceptId } } : {}) }, select: { id: true, name: true, trainerId: true } });
  if (dup) {
    const visible = ctx.actor.role === "owner" || dup.trainerId === ctx.actor.staffId;
    throw new MemberActionError(visible ? `${dup.name} already has this number in your gym.` : "Someone in your gym already has this number. Ask the owner.");
  }
  return phone;
}

async function activeTrainer(ctx: StaffCtx, trainerId: string) {
  const t = await ctx.db.staff.findFirst({ where: { id: trainerId, role: "trainer", active: true }, select: { id: true, name: true } });
  if (!t) throw new MemberActionError("Pick an active trainer.");
  return t;
}

async function clearOpen(ctx: StaffCtx, memberId: string, kinds: string[]) {
  await ctx.db.followUp.deleteMany({ where: { memberId, doneAt: null, kind: { in: kinds } } });
}

// ─────────────── Leads ───────────────

export type NewLead = { name: string; phone: string; source?: string | null; trainerId?: string | null; trialStartsOn?: string | null };

/** Add a lead: name, phone, source (BRD: under 20 seconds). A trainer's own leads are assigned to them. */
export async function createLead(ctx: StaffCtx, input: NewLead, now = new Date()) {
  if (!can(ctx.actor, "members.create")) throw new MemberActionError("Not allowed");
  const name = input.name.trim().replace(/\s+/g, " ");
  if (name.length < 2) throw new MemberActionError("Enter the person's name.");
  const phone = await phoneOrThrow(ctx, input.phone);
  let trainerId: string | null = null;
  if (ctx.actor.role === "trainer") trainerId = ctx.actor.staffId;
  else if (input.trainerId) trainerId = (await activeTrainer(ctx, input.trainerId)).id;

  const member = await ctx.db.member.create({
    data: { gymId: ctx.actor.gymId, name, phone, source: input.source?.trim() || null, status: "enquiry", trainerId },
  });
  await ctx.db.followUp.createMany({
    data: leadFollowUps(now).map((f) => ({ ...f, gymId: ctx.actor.gymId, memberId: member.id })),
  });
  await event(ctx, "member.lead_created", member.id, { source: member.source, trainerId });
  if (input.trialStartsOn) return bookTrial(ctx, member.id, input.trialStartsOn);
  return member;
}

/** Book (or move) a trial. Clears the open lead follow-ups and sets trial-day reminders. */
export async function bookTrial(ctx: StaffCtx, memberId: string, startDay: string, endDay?: string | null) {
  const m = await visibleMember(ctx, memberId);
  if (!canDo("book_trial", m.status)) throw new MemberActionError("Only an enquiry or a trial can be booked for a trial.");
  if (!isDay(startDay)) throw new MemberActionError("Pick the trial's first day.");
  const end = endDay || defaultTrialEnd(startDay);
  if (!isDay(end) || end < startDay) throw new MemberActionError("The trial can't end before it starts.");

  await clearOpen(ctx, m.id, AUTO_KINDS);
  const updated = await ctx.db.member.update({
    where: { id: m.id },
    data: { status: "trial", trialStartsOn: dateOnly(startDay), trialEndsOn: dateOnly(end), closedReason: null },
  });
  await ctx.db.followUp.createMany({
    data: trialFollowUps(startDay, end).map((f) => ({ ...f, gymId: ctx.actor.gymId, memberId: m.id })),
  });
  await event(ctx, m.status === "trial" ? "member.trial_moved" : "member.trial_booked", m.id, { from: startDay, to: end });
  return updated;
}

/** Close a lead with a reason. The source stays, so the funnel still counts it. */
export async function closeLead(ctx: StaffCtx, memberId: string, reason: string) {
  const m = await visibleMember(ctx, memberId);
  if (!canDo("close", m.status)) throw new MemberActionError("Only an enquiry or a trial can be closed.");
  const why = reason.trim();
  if (!why) throw new MemberActionError("Pick a reason.");
  await clearOpen(ctx, m.id, AUTO_KINDS);
  const updated = await ctx.db.member.update({ where: { id: m.id }, data: { status: "closed", closedReason: why } });
  await event(ctx, "member.lead_closed", m.id, { reason: why, was: m.status });
  return updated;
}

/** Reopen a closed lead as an enquiry, with one follow-up tomorrow. */
export async function reopenLead(ctx: StaffCtx, memberId: string, now = new Date()) {
  const m = await visibleMember(ctx, memberId);
  if (!canDo("reopen", m.status)) throw new MemberActionError("Only a closed lead can be reopened.");
  const updated = await ctx.db.member.update({ where: { id: m.id }, data: { status: "enquiry", closedReason: null } });
  await ctx.db.followUp.create({ data: { gymId: ctx.actor.gymId, memberId: m.id, kind: "lead_day_1", dueAt: leadFollowUps(now)[0]!.dueAt } });
  await event(ctx, "member.lead_reopened", m.id);
  return updated;
}

/** Stand-in for the wave 2 convert flow (plan, payment): the lead becomes a member. */
export async function markJoined(ctx: StaffCtx, memberId: string) {
  const m = await visibleMember(ctx, memberId);
  if (!canDo("mark_joined", m.status)) throw new MemberActionError("Already a member.");
  await clearOpen(ctx, m.id, [...LEAD_KINDS, ...TRIAL_KINDS]);
  const updated = await ctx.db.member.update({ where: { id: m.id }, data: { status: "active", closedReason: null } });
  await event(ctx, "member.joined", m.id, { was: m.status });
  return updated;
}

// ─────────────── Members ───────────────

/** Assign (or unassign, with null) a trainer for one or many members. Owner only. Returns how many changed. */
export async function assignTrainer(ctx: StaffCtx, memberIds: string[], trainerId: string | null) {
  if (!can(ctx.actor, "members.assignTrainer")) throw new MemberActionError("Only the owner can assign trainers.");
  const ids = [...new Set(memberIds)];
  if (!ids.length) throw new MemberActionError("Pick at least one member.");
  const trainer = trainerId ? await activeTrainer(ctx, trainerId) : null;
  const members = await ctx.db.member.findMany({ where: { AND: [{ id: { in: ids } }, memberScope(ctx.actor)] }, select: { id: true, trainerId: true } });
  if (members.length !== ids.length) throw new MemberActionError(NOT_FOUND);
  let changed = 0;
  for (const m of members) {
    if (m.trainerId === (trainer?.id ?? null)) continue;
    await ctx.db.member.update({ where: { id: m.id }, data: { trainerId: trainer?.id ?? null } });
    await event(ctx, "member.trainer_changed", m.id, { from: m.trainerId, to: trainer?.id ?? null, toName: trainer?.name ?? null });
    changed++;
  }
  return changed;
}

/** Edit name, phone and source. */
export async function updateDetails(ctx: StaffCtx, memberId: string, input: { name: string; phone: string; source?: string | null }) {
  const m = await visibleMember(ctx, memberId);
  const name = input.name.trim().replace(/\s+/g, " ");
  if (name.length < 2) throw new MemberActionError("Enter the person's name.");
  const phone = await phoneOrThrow(ctx, input.phone, m.id);
  const source = input.source?.trim() || null;
  const changed = [name !== m.name && "name", phone !== m.phone && "phone", source !== m.source && "source"].filter(Boolean) as string[];
  if (!changed.length) return m;
  if (phone !== m.phone && m.userId) {
    throw new MemberActionError("This member already has a login on the old number. Changing a login's number comes later; ask us to do it for now.");
  }
  const updated = await ctx.db.member.update({ where: { id: m.id }, data: { name, phone, source } });
  await event(ctx, "member.details_changed", m.id, { fields: changed.join(",") });
  return updated;
}

// ─────────────── Follow-ups ───────────────

/** Add a follow-up on a day (10:00 India time), with an optional note. */
export async function addFollowUp(ctx: StaffCtx, memberId: string, day: string, note?: string | null, now = new Date()) {
  const m = await visibleMember(ctx, memberId);
  if (!isDay(day)) throw new MemberActionError("Pick a day.");
  if (day < indiaDay(now)) throw new MemberActionError("Pick today or a later day.");
  const f = await ctx.db.followUp.create({
    data: { gymId: ctx.actor.gymId, memberId: m.id, kind: "custom", dueAt: atIndiaTime(day, 10), note: note?.trim() || null },
  });
  await event(ctx, "followup.added", m.id, { day, followUpId: f.id });
  return f;
}

/** Tick a follow-up done. Doing it twice changes nothing. */
export async function completeFollowUp(ctx: StaffCtx, followUpId: string, now = new Date()) {
  const f = await ctx.db.followUp.findFirst({ where: { id: followUpId, ...memberOwnedScope(ctx.actor) } });
  if (!f) throw new MemberActionError("Follow-up not found.");
  if (f.doneAt) return f;
  const done = await ctx.db.followUp.update({ where: { id: f.id }, data: { doneAt: now, doneBy: ctx.actor.userId } });
  await event(ctx, "followup.done", f.memberId, { kind: f.kind, followUpId: f.id });
  return done;
}
