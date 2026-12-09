import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { RULES } from "@/config/rules";
import { memberOwnedScope } from "@/lib/access";
import { recordEvent } from "@/lib/events";
import { completeFollowUp, type StaffCtx } from "@/lib/members/service";
import { waLink } from "@/lib/members/whatsapp";
import { ALERT_TABS, severity, type AlertTab } from "./kinds";
import { alertMessage, TEMPLATE_KEY } from "./templates";
import { ALERT_KINDS } from "./kinds";

/**
 * The alerts inbox: reads and the four things staff do with an alert (WhatsApp, done, snooze,
 * dismiss). Trainers see alerts for their assigned members only; the owner sees all (lib/access).
 */
export class AlertActionError extends Error {}

export type AlertView = "open" | "snoozed" | "closed";

function viewWhere(view: AlertView, now: Date): Prisma.AlertWhereInput {
  switch (view) {
    case "open":
      return { OR: [{ status: "open" }, { status: "snoozed", snoozedUntil: { lte: now } }] };
    case "snoozed":
      return { status: "snoozed", snoozedUntil: { gt: now } };
    case "closed":
      return { status: { in: ["done", "dismissed", "cleared"] }, resolvedAt: { gte: new Date(now.getTime() - 14 * 86_400_000) } };
  }
}

function scopeWhere(ctx: StaffCtx, trainer?: string): Prisma.AlertWhereInput {
  const and: Prisma.AlertWhereInput[] = [memberOwnedScope(ctx.actor)];
  if (ctx.actor.role === "owner" && trainer) and.push({ member: { trainerId: trainer === "none" ? null : trainer } });
  return { AND: and };
}

export async function listAlerts(ctx: StaffCtx, q: { tab?: AlertTab; view?: AlertView; trainer?: string; take?: number }, now = new Date()) {
  const tab = ALERT_TABS.find((t) => t.key === q.tab) ?? ALERT_TABS[0];
  const rows = await ctx.db.alert.findMany({
    where: { AND: [viewWhere(q.view ?? "open", now), scopeWhere(ctx, q.trainer), { kind: { in: [...tab.kinds] } }] },
    orderBy: [{ dueOn: "asc" }, { raisedAt: "asc" }],
    take: 500,
    select: {
      id: true, kind: true, status: true, dueOn: true, data: true, raisedAt: true, snoozedUntil: true, contactedAt: true, resolvedAt: true,
      member: { select: { id: true, name: true, phone: true, status: true, trainer: { select: { id: true, name: true } } } },
    },
  });
  if (q.view === "closed") rows.sort((a, b) => (b.resolvedAt?.getTime() ?? 0) - (a.resolvedAt?.getTime() ?? 0));
  else rows.sort((a, b) => severity(a.kind) - severity(b.kind) || a.dueOn.getTime() - b.dueOn.getTime());
  return q.take ? rows.slice(0, q.take) : rows;
}
export type AlertRow = Awaited<ReturnType<typeof listAlerts>>[number];

/** Open alerts per tab, for the tab chips and the dashboard. */
export async function alertCounts(ctx: StaffCtx, trainer?: string, now = new Date()) {
  const rows = await ctx.db.alert.groupBy({ by: ["kind"], where: { AND: [viewWhere("open", now), scopeWhere(ctx, trainer)] }, _count: true });
  const byKind = new Map(rows.map((r) => [r.kind, r._count]));
  return Object.fromEntries(ALERT_TABS.map((t) => [t.key, t.kinds.reduce((n, k) => n + (byKind.get(k) ?? 0), 0)])) as Record<AlertTab, number>;
}

async function visibleAlert(ctx: StaffCtx, id: string) {
  const a = await ctx.db.alert.findFirst({
    where: { id, ...memberOwnedScope(ctx.actor) },
    include: { member: { select: { id: true, name: true, phone: true, trainer: { select: { name: true } } } } },
  });
  if (!a) throw new AlertActionError("Alert not found, or not for one of your members.");
  return a;
}

function event(ctx: StaffCtx, type: string, a: { id: string; kind: string; memberId: string }, data: Record<string, string | number | null> = {}) {
  return recordEvent(ctx.db, ctx.actor.gymId, { type, subjectType: "member", subjectId: a.memberId, actorId: ctx.actor.userId, data: { alertId: a.id, kind: a.kind, ...data } });
}

/** Done. For a follow-up alert this also ticks the follow-up done. */
export async function markAlertDone(ctx: StaffCtx, id: string, now = new Date()) {
  const a = await visibleAlert(ctx, id);
  if (a.status === "done") return a;
  if (a.kind === "follow_up_due") {
    const f = (a.data as Record<string, unknown>)?.followUpId;
    if (typeof f === "string") await completeFollowUp(ctx, f, now);
  }
  const out = await ctx.db.alert.update({ where: { id: a.id }, data: { status: "done", resolvedAt: now, resolvedBy: ctx.actor.userId, snoozedUntil: null } });
  await event(ctx, "alert.done", a);
  return out;
}

export async function snoozeAlert(ctx: StaffCtx, id: string, days: number, now = new Date()) {
  if (!(RULES.alerts.snoozeDays as readonly number[]).includes(days)) throw new AlertActionError("Pick how long to snooze.");
  const a = await visibleAlert(ctx, id);
  if (a.status !== "open" && a.status !== "snoozed") throw new AlertActionError("This alert is already closed.");
  const until = new Date(now.getTime() + days * 86_400_000);
  const out = await ctx.db.alert.update({ where: { id: a.id }, data: { status: "snoozed", snoozedUntil: until } });
  await event(ctx, "alert.snoozed", a, { days });
  return out;
}

export async function dismissAlert(ctx: StaffCtx, id: string, now = new Date()) {
  const a = await visibleAlert(ctx, id);
  if (a.status === "dismissed") return a;
  const out = await ctx.db.alert.update({ where: { id: a.id }, data: { status: "dismissed", resolvedAt: now, resolvedBy: ctx.actor.userId, snoozedUntil: null } });
  await event(ctx, "alert.dismissed", a);
  return out;
}

/** Bring a done or dismissed alert back to the inbox. */
export async function reopenAlert(ctx: StaffCtx, id: string) {
  const a = await visibleAlert(ctx, id);
  if (a.status !== "done" && a.status !== "dismissed") throw new AlertActionError("Only done or dismissed alerts can be reopened.");
  const out = await ctx.db.alert.update({ where: { id: a.id }, data: { status: "open", resolvedAt: null, resolvedBy: null } });
  await event(ctx, "alert.reopened", a);
  return out;
}

/** The gym's own templates, keyed "alert.<kind>". */
export async function templateOverrides(ctx: Pick<StaffCtx, "db">): Promise<Map<string, string>> {
  const rows = await ctx.db.messageTemplate.findMany({ where: { key: { in: ALERT_KINDS.map(TEMPLATE_KEY) } }, select: { key: true, body: true } });
  return new Map(rows.map((r) => [r.key, r.body]));
}

/**
 * One-tap WhatsApp: logs the send (messages row, status one_tap, who sent it) and returns the
 * wa.me link that opens WhatsApp on the sender's phone with the text filled in.
 * We log the tap, not delivery: the sender can still edit or not send it in WhatsApp.
 */
export async function oneTapWhatsApp(ctx: StaffCtx, id: string, gymName: string, now = new Date()) {
  const a = await visibleAlert(ctx, id);
  const body = alertMessage(a, { name: a.member.name, trainerName: a.member.trainer?.name }, gymName, await templateOverrides(ctx));
  const msg = await ctx.db.message.create({
    data: {
      gymId: ctx.actor.gymId, memberId: a.memberId, direction: "outbound", templateKey: TEMPLATE_KEY(a.kind as never), body,
      status: "one_tap", sentAt: now, sentBy: ctx.actor.userId, alertId: a.id,
    },
  });
  await ctx.db.alert.update({ where: { id: a.id }, data: { contactedAt: now } });
  await event(ctx, "message.one_tap", a, { messageId: msg.id });
  return waLink(a.member.phone, body);
}

/** Recent one-tap sends, newest first, for the send log. */
export async function sendLog(ctx: StaffCtx, take = 100) {
  const rows = await ctx.db.message.findMany({
    where: { direction: "outbound", ...(ctx.actor.role === "owner" ? {} : { sentBy: ctx.actor.userId }) },
    orderBy: { createdAt: "desc" },
    take,
    select: { id: true, templateKey: true, body: true, status: true, sentAt: true, createdAt: true, sentBy: true, member: { select: { id: true, name: true } } },
  });
  const senders = [...new Set(rows.map((r) => r.sentBy).filter((x): x is string => !!x))];
  const staff = senders.length ? await ctx.db.staff.findMany({ where: { userId: { in: senders } }, select: { userId: true, name: true } }) : [];
  const name = new Map(staff.map((s) => [s.userId, s.name]));
  return rows.map((r) => ({ ...r, senderName: r.sentBy ? name.get(r.sentBy) ?? "Staff" : "System" }));
}

/** Save or reset (empty body) the gym's text for one alert kind. Owner only. */
export async function saveTemplate(ctx: StaffCtx, kind: string, body: string) {
  if (ctx.actor.role !== "owner") throw new AlertActionError("Only the owner can change message templates.");
  if (!(ALERT_KINDS as readonly string[]).includes(kind)) throw new AlertActionError("Unknown alert type.");
  const key = TEMPLATE_KEY(kind as never);
  const text = body.trim();
  if (!text) {
    await ctx.db.messageTemplate.deleteMany({ where: { key } });
  } else {
    if (text.length > 1000) throw new AlertActionError("Keep it under 1,000 characters.");
    await ctx.db.messageTemplate.upsert({ where: { gymId_key: { gymId: ctx.actor.gymId, key } }, update: { body: text }, create: { gymId: ctx.actor.gymId, key, category: "utility", body: text } });
  }
  await recordEvent(ctx.db, ctx.actor.gymId, { type: text ? "template.saved" : "template.reset", subjectType: "template", subjectId: key, actorId: ctx.actor.userId });
}
