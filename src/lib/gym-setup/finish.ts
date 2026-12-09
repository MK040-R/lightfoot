import "server-only";
import type { GymDb } from "@/lib/db/scoped";
import type { Actor } from "@/lib/access";
import { can } from "@/lib/access";
import { recordEvent } from "@/lib/events";
import { SalesError, savePackage, savePlan } from "@/lib/memberships/service";

type Ctx = { actor: Extract<Actor, { kind: "staff" }>; db: GymDb };

/** Mark the setup guide finished (or bring it back). Only the owner. */
export async function setSetupDone(ctx: Ctx, done: boolean) {
  if (!can(ctx.actor, "gym.settings")) throw new Error("Only the owner can do this");
  await ctx.db.gym.update({ where: { id: ctx.actor.gymId }, data: { setupDoneAt: done ? new Date() : null } });
  await recordEvent(ctx.db, ctx.actor.gymId, { type: done ? "gym.setup_finished" : "gym.setup_reopened", subjectType: "gym", subjectId: ctx.actor.gymId, actorId: ctx.actor.userId });
}

export type Starter =
  | { kind: "plan"; name: string; days: number; price: string }
  | { kind: "package"; name: string; sessions: number; days: number; price: string };

/** Price in rupees as typed ("1,500", "₹1500", "1500.50") to paise, or null if unreadable. */
export function rupeesToPaise(s: string): number | null {
  const t = s.replace(/[₹,\s]|rs\.?/gi, "");
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(t)) return null;
  return Math.round(Number(t) * 100);
}

/** Add the ticked starter plans and packages in one go. Every price must be filled in first. */
export async function addStarters(ctx: Ctx, items: Starter[]) {
  if (!items.length) throw new SalesError("Tick at least one plan.");
  if (items.length > 12) throw new SalesError("At most 12 at a time.");
  const missing = items.filter((i) => rupeesToPaise(i.price) === null);
  if (missing.length) throw new SalesError(`Enter a price for ${missing.map((m) => m.name).join(", ")}.`);
  let plans = 0, packages = 0;
  for (const i of items) {
    const pricePaise = rupeesToPaise(i.price)!;
    if (i.kind === "plan") { await savePlan(ctx, { name: i.name, durationDays: i.days, pricePaise }); plans++; }
    else { await savePackage(ctx, { name: i.name, sessions: i.sessions, validDays: i.days, pricePaise }); packages++; }
  }
  return { plans, packages };
}
