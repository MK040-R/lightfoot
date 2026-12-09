import { RULES } from "@/config/rules";
import { addDays, dayOf } from "@/lib/members/dates";

/**
 * Memberships, PT packages and dues as pure functions, so every rule is unit-tested without a
 * database. Days are India calendar days as YYYY-MM-DD; DATE columns come in as UTC midnight.
 *
 * A subscription runs from startsOn to endsOn inclusive. A freeze pushes endsOn later by the
 * frozen days (decided at freeze time; unfreezing early gives the unused days back).
 */

export type SubKind = "membership" | "pt";
export type SubState = "upcoming" | "active" | "frozen" | "ended" | "cancelled";

export type SubRow = {
  id: string;
  planId: string | null;
  packageId: string | null;
  startsOn: Date;
  endsOn: Date;
  status: "active" | "ended" | "cancelled" | "paused";
  pricePaise: number;
  sessionsTotal: number | null;
  sessionsUsed: number;
  frozenFrom: Date | null;
  frozenUntil: Date | null;
  frozenDays: number;
};

export type PayRow = { subscriptionId: string | null; amountPaise: number; status: string };

export function kindOf(s: Pick<SubRow, "packageId" | "sessionsTotal">): SubKind {
  return s.packageId || s.sessionsTotal ? "pt" : "membership";
}

/** Days from a to b inclusive (a ≤ b), e.g. the same day → 1. */
export function daysInclusive(a: string, b: string): number {
  return Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000) + 1;
}

/** Last day of something that starts on `start` and lasts `days` days. */
export function endFor(start: string, days: number): string {
  return addDays(start, Math.max(1, days) - 1);
}

/** Where a subscription stands on `today`. */
export function stateOn(s: SubRow, today: string): SubState {
  if (s.status === "cancelled") return "cancelled";
  const start = dayOf(s.startsOn);
  const end = dayOf(s.endsOn);
  if (s.frozenFrom && s.frozenUntil) {
    const from = dayOf(s.frozenFrom);
    const until = dayOf(s.frozenUntil);
    if (from <= today && today <= until) return "frozen";
  }
  if (today < start) return "upcoming";
  if (today > end) return "ended";
  if (kindOf(s) === "pt" && s.sessionsTotal != null && s.sessionsUsed >= s.sessionsTotal) return "ended";
  return "active";
}

/** Paid towards a subscription (pending and void payments don't count). */
export function paidFor(subId: string, payments: PayRow[]): number {
  return payments.filter((p) => p.subscriptionId === subId && p.status === "paid").reduce((a, p) => a + p.amountPaise, 0);
}

/** What is still owed on a subscription. Never negative; a cancelled one owes nothing. */
export function dueFor(s: SubRow, payments: PayRow[]): number {
  if (s.status === "cancelled") return 0;
  return Math.max(0, s.pricePaise - paidFor(s.id, payments));
}

export type Summary = {
  /** The membership covering today (active or frozen), else null. */
  membership: SubRow | null;
  membershipState: SubState | null;
  /** Membership bought to start after the current one. */
  nextMembership: SubRow | null;
  /** Latest membership end, counting renewals already bought. */
  coveredUntil: string | null;
  daysLeft: number | null;
  pt: SubRow | null;
  ptSessionsLeft: number | null;
  duePaise: number;
  /** Subscriptions with money owed, oldest first. */
  dues: { sub: SubRow; duePaise: number }[];
};

export function summarise(subs: SubRow[], payments: PayRow[], today: string): Summary {
  const live = subs.filter((s) => s.status !== "cancelled");
  const byStart = [...live].sort((a, b) => +a.startsOn - +b.startsOn);
  const memberships = byStart.filter((s) => kindOf(s) === "membership");
  const current = memberships.find((s) => ["active", "frozen"].includes(stateOn(s, today))) ?? null;
  const upcoming = memberships.filter((s) => stateOn(s, today) === "upcoming");
  const pts = byStart.filter((s) => kindOf(s) === "pt");
  const pt = pts.find((s) => ["active", "frozen"].includes(stateOn(s, today))) ?? pts.find((s) => stateOn(s, today) === "upcoming") ?? null;
  const ends = [current, ...upcoming].filter((s): s is SubRow => !!s).map((s) => dayOf(s.endsOn)).sort();
  const coveredUntil = ends.at(-1) ?? null;
  const dues = byStart.map((sub) => ({ sub, duePaise: dueFor(sub, payments) })).filter((d) => d.duePaise > 0);
  return {
    membership: current,
    membershipState: current ? stateOn(current, today) : null,
    nextMembership: upcoming[0] ?? null,
    coveredUntil,
    daysLeft: coveredUntil && current ? daysInclusive(today, coveredUntil) : null,
    pt,
    ptSessionsLeft: pt?.sessionsTotal != null ? Math.max(0, pt.sessionsTotal - pt.sessionsUsed) : null,
    duePaise: dues.reduce((a, d) => a + d.duePaise, 0),
    dues,
  };
}

/** First day of a renewal: the day after the latest membership ends, or today if that's past. */
export function renewalStart(subs: SubRow[], today: string): string {
  const ends = subs.filter((s) => s.status !== "cancelled" && kindOf(s) === "membership").map((s) => dayOf(s.endsOn)).sort();
  const last = ends.at(-1);
  return last && last >= today ? addDays(last, 1) : today;
}

export type MemberStatus = "enquiry" | "trial" | "active" | "at_risk" | "lapsed" | "gone" | "paused" | "closed";

/**
 * The member status memberships imply, given the stored one. Only moves members who have
 * bought something: leads, trials and closed leads are left alone, and so are at-risk and gone,
 * which the nightly risk rules own (an at-risk member who renews becomes active again, and a
 * gone member who renews comes back).
 *   frozen membership today          → paused
 *   active membership today          → active (also clears at_risk/lapsed/gone/paused)
 *   none today, but one in the past  → lapsed (from active, at_risk or paused)
 */
export function impliedStatus(current: MemberStatus, subs: SubRow[], today: string, renewedNow = false): MemberStatus {
  const memberships = subs.filter((s) => s.status !== "cancelled" && kindOf(s) === "membership");
  const states = memberships.map((s) => stateOn(s, today));
  if (states.includes("frozen")) return "paused";
  if (states.includes("active")) {
    if (current === "at_risk" && !renewedNow) return "at_risk";
    return "active";
  }
  if (["enquiry", "trial", "closed", "gone"].includes(current)) return current;
  if (states.includes("ended") && ["active", "at_risk", "paused"].includes(current)) return "lapsed";
  return current;
}

export type FreezePlan = { from: string; until: string; days: number; newEnd: string };

/**
 * Freeze a membership from `from` to `until` inclusive. The end date moves later by the same
 * number of days. Checks: dates in order, inside the membership, not in the past, one freeze at
 * a time, within the plan's freeze allowance and the gym-wide cap.
 */
export function planFreeze(s: SubRow, from: string, until: string, today: string, maxDays: number | null): FreezePlan | string {
  if (s.status === "cancelled") return "This membership was cancelled.";
  const state = stateOn(s, today);
  if (state === "frozen" || (s.frozenUntil && dayOf(s.frozenUntil) >= today)) return "Already frozen, or a freeze is booked. Unfreeze it first.";
  if (state === "ended") return "This membership has ended. Renew instead.";
  if (from < today) return "A freeze can't start in the past.";
  if (until < from) return "The freeze can't end before it starts.";
  const start = dayOf(s.startsOn);
  const end = dayOf(s.endsOn);
  if (from < start || from > end) return "The freeze must start while the membership runs.";
  const days = daysInclusive(from, until);
  if (days > RULES.memberships.maxFreezeDaysAtOnce) return `A single freeze can be at most ${RULES.memberships.maxFreezeDaysAtOnce} days.`;
  if (maxDays != null && s.frozenDays + days > maxDays) {
    const left = Math.max(0, maxDays - s.frozenDays);
    return left ? `This plan allows ${maxDays} freeze days; ${left} left.` : `This plan allows ${maxDays} freeze days, all used.`;
  }
  return { from, until, days, newEnd: addDays(end, days) };
}

/** Unfreeze on `today`: days not yet used come back off the end date. */
export function planUnfreeze(s: SubRow, today: string): { returnedDays: number; newEnd: string; until: string } | string {
  if (!s.frozenFrom || !s.frozenUntil) return "Not frozen.";
  const from = dayOf(s.frozenFrom);
  const until = dayOf(s.frozenUntil);
  if (today > until) return "This freeze already ended.";
  // Unfreezing on the first frozen day (or before it starts) cancels it entirely.
  const lastFrozen = today <= from ? addDays(from, -1) : addDays(today, -1);
  const returnedDays = daysInclusive(lastFrozen, until) - 1;
  return { returnedDays, newEnd: addDays(dayOf(s.endsOn), -returnedDays), until: lastFrozen };
}

/** Split a payment over what is owed, oldest first. Returns null if it is more than is owed. */
export function allocate(amountPaise: number, dues: { subId: string; duePaise: number }[]): { subId: string; amountPaise: number }[] | null {
  let left = amountPaise;
  const out: { subId: string; amountPaise: number }[] = [];
  for (const d of dues) {
    if (left <= 0) break;
    const take = Math.min(left, d.duePaise);
    if (take > 0) out.push({ subId: d.subId, amountPaise: take });
    left -= take;
  }
  return left > 0 ? null : out;
}
