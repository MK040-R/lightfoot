import "server-only";
import { RULES, RULES_VERSION } from "@/config/rules";
import { prisma } from "@/lib/db/client";
import { forGym, type GymDb } from "@/lib/db/scoped";
import { recordEvent } from "@/lib/events";
import { dateOnly, indiaDay } from "@/lib/members/dates";
import { evaluate, type RiskRule } from "./rules";
import { readGymSnapshot } from "./sources";

/**
 * Runs the alert rules for one gym and brings the alerts table in line:
 *   new condition                → alert raised (open)
 *   condition still there        → data refreshed; done or dismissed alerts stay closed
 *   condition gone               → open or snoozed alert marked "cleared"
 * It also keeps the two fixed at-risk rules (BRD 6.5) as risk_flags, and moves members between
 * active and at_risk. Safe to run twice: alerts are unique per (gym, key).
 */
export async function syncGymAlerts(db: GymDb, gymId: string, now = new Date()) {
  const snap = await readGymSnapshot(db, now);
  const { alerts, risks } = evaluate(snap, now);

  const existing = await db.alert.findMany({ select: { id: true, key: true, status: true, data: true, dueOn: true } });
  const byKey = new Map(existing.map((a) => [a.key, a]));
  const wanted = new Set(alerts.map((a) => a.key));

  const fresh = alerts.filter((a) => !byKey.has(a.key));
  if (fresh.length) {
    await db.alert.createMany({
      data: fresh.map((a) => ({ gymId, memberId: a.memberId, kind: a.kind, key: a.key, dueOn: dateOnly(a.dueOn), data: a.data, rulesVersion: RULES_VERSION, raisedAt: now })),
      skipDuplicates: true,
    });
  }
  let refreshed = 0;
  for (const a of alerts) {
    const old = byKey.get(a.key);
    if (!old) continue;
    if (old.status === "cleared") {
      // The condition came back (e.g. a payment was reversed): open it again.
      await db.alert.update({ where: { id: old.id }, data: { status: "open", data: a.data, dueOn: dateOnly(a.dueOn), resolvedAt: null, resolvedBy: null, raisedAt: now } });
      refreshed++;
    } else if ((old.status === "open" || old.status === "snoozed") && stable(old.data) !== stable(a.data)) {
      await db.alert.update({ where: { id: old.id }, data: { data: a.data, dueOn: dateOnly(a.dueOn) } });
      refreshed++;
    }
  }
  const gone = existing.filter((a) => (a.status === "open" || a.status === "snoozed") && !wanted.has(a.key)).map((a) => a.id);
  if (gone.length) await db.alert.updateMany({ where: { id: { in: gone } }, data: { status: "cleared", resolvedAt: now, resolvedBy: null } });

  const risk = await syncRisk(db, gymId, risks, now);
  await recordEvent(db, gymId, { type: "alerts.synced", subjectType: "gym", subjectId: gymId, data: { raised: fresh.length, refreshed, cleared: gone.length, ...risk, rulesVersion: RULES_VERSION } });
  return { raised: fresh.length, refreshed, cleared: gone.length, ...risk };
}

/** JSON with sorted keys: Postgres jsonb doesn't keep key order. */
function stable(v: unknown): string {
  if (v && typeof v === "object" && !Array.isArray(v)) {
    return "{" + Object.keys(v).sort().map((k) => JSON.stringify(k) + ":" + stable((v as Record<string, unknown>)[k])).join(",") + "}";
  }
  return JSON.stringify(v ?? null);
}

/** Risk flags per (member, rule), and the active ↔ at_risk status they drive. */
async function syncRisk(db: GymDb, gymId: string, risks: { memberId: string; rule: RiskRule }[], now: Date) {
  const today = dateOnly(indiaDay(now));
  const want = new Set(risks.map((r) => `${r.memberId}:${r.rule}`));
  const open = await db.riskFlag.findMany({ where: { clearedOn: null }, select: { id: true, memberId: true, rule: true } });
  const have = new Set(open.map((f) => `${f.memberId}:${f.rule}`));

  const raise = risks.filter((r) => !have.has(`${r.memberId}:${r.rule}`));
  if (raise.length) await db.riskFlag.createMany({ data: raise.map((r) => ({ gymId, memberId: r.memberId, rule: r.rule, raisedOn: today })) });
  const clear = open.filter((f) => !want.has(`${f.memberId}:${f.rule}`)).map((f) => f.id);
  if (clear.length) await db.riskFlag.updateMany({ where: { id: { in: clear } }, data: { clearedOn: today } });

  const atRiskIds = [...new Set(risks.map((r) => r.memberId))];
  const toRisk = await db.member.findMany({ where: { status: "active", id: { in: atRiskIds } }, select: { id: true } });
  const toActive = await db.member.findMany({ where: { status: "at_risk", id: { notIn: atRiskIds } }, select: { id: true } });
  for (const m of toRisk) {
    await db.member.update({ where: { id: m.id }, data: { status: "at_risk" } });
    const rules = risks.filter((r) => r.memberId === m.id).map((r) => r.rule).join(",");
    await recordEvent(db, gymId, { type: "member.at_risk", subjectType: "member", subjectId: m.id, data: { rules, rulesVersion: RULES_VERSION } });
  }
  for (const m of toActive) {
    await db.member.update({ where: { id: m.id }, data: { status: "active" } });
    await recordEvent(db, gymId, { type: "member.back_to_active", subjectType: "member", subjectId: m.id, data: { rulesVersion: RULES_VERSION } });
  }
  return { flagsRaised: raise.length, flagsCleared: clear.length, nowAtRisk: toRisk.length, backToActive: toActive.length };
}

/** Re-run the rules for a gym if the last run is older than RULES.alerts.syncEveryMinutes. */
export async function ensureAlertsFresh(gymId: string, now = new Date()) {
  const db = forGym(prisma, gymId);
  const last = await db.event.findFirst({ where: { type: "alerts.synced" }, orderBy: { at: "desc" }, select: { at: true } });
  if (last && now.getTime() - last.at.getTime() < RULES.alerts.syncEveryMinutes * 60_000) return null;
  return syncGymAlerts(db, gymId, now);
}

/** Nightly: every gym. */
export async function syncAllGyms(now = new Date()) {
  const gyms = await prisma.gym.findMany({ select: { id: true } });
  const out: Record<string, Awaited<ReturnType<typeof syncGymAlerts>>> = {};
  for (const g of gyms) out[g.id] = await syncGymAlerts(forGym(prisma, g.id), g.id, now);
  return out;
}
