import { RULES } from "@/config/rules";
import { addDays, dayOf, indiaDay } from "@/lib/members/dates";
import type { AlertKind } from "./kinds";

/**
 * The alert rules, as pure functions over a snapshot of one gym (sources.ts reads it).
 * No database here, so every rule is unit-tested. Numbers come from RULES (config/rules.ts).
 *
 *   at_risk_no_visit  member (active or at risk) with no visit for RULES.atRisk.noVisitDays
 *   renewal_due       membership or PT package ends within RULES.atRisk.endingWithinDays, nothing after it
 *   renewal_overdue   it ended, nothing after it, for up to RULES.alerts.renewalOverdueForDays
 *   dues              a running subscription paid less than its price
 *   trial_ending      a trial ends soon with no "trial ends" follow-up, or ended and they haven't joined
 *   follow_up_due     an open follow-up due today or earlier
 *
 * Also returns the two fixed at-risk rules (BRD 6.5) per member: no_visit and ending.
 */

export type SubscriptionSnap = {
  id: string;
  kind: "plan" | "pt";
  name: string;
  startsOn: Date; // DATE column (UTC midnight)
  endsOn: Date;
  status: string; // active, ended, cancelled, paused
  pricePaise: number | null;
  paidPaise: number;
};

export type MemberSnap = {
  id: string;
  name: string;
  status: string;
  createdAt: Date;
  trialEndsOn: Date | null;
  pausedUntil: Date | null;
  lastVisitAt: Date | null;
  subscriptions: SubscriptionSnap[];
  openFollowUps: { id: string; kind: string; dueAt: Date; note: string | null }[];
  hasTrialEndFollowUp: boolean; // any trial_end follow-up, open or done, for the current trial
};

export type GymSnap = {
  /** First visit ever recorded in this gym. Until attendance is tracked, nobody is "not visiting". */
  attendanceSince: Date | null;
  members: MemberSnap[];
};

export type AlertData = Record<string, string | number | boolean | null>;
export type AlertDraft = { key: string; kind: AlertKind; memberId: string; dueOn: string; data: AlertData };
export type RiskRule = "no_visit" | "ending";
export type RiskDraft = { memberId: string; rule: RiskRule };

const DAY_MS = 86_400_000;
const daysBetween = (fromDay: string, toDay: string) => Math.round((Date.parse(toDay) - Date.parse(fromDay)) / DAY_MS);

const RETAINED = new Set(["active", "at_risk"]);

function isPaused(m: MemberSnap, today: string): boolean {
  return m.status === "paused" || (m.pausedUntil !== null && dayOf(m.pausedUntil) >= today);
}

/** The subscription of a kind that ends last (ignores cancelled ones). */
function latest(subs: SubscriptionSnap[], kind: "plan" | "pt"): SubscriptionSnap | undefined {
  return subs
    .filter((s) => s.kind === kind && s.status !== "cancelled")
    .sort((a, b) => b.endsOn.getTime() - a.endsOn.getTime())[0];
}

export function evaluate(snap: GymSnap, now: Date): { alerts: AlertDraft[]; risks: RiskDraft[] } {
  const today = indiaDay(now);
  const alerts: AlertDraft[] = [];
  const risks: RiskDraft[] = [];
  const attendanceDay = snap.attendanceSince ? indiaDay(snap.attendanceSince) : null;

  for (const m of snap.members) {
    if (m.status === "closed" || m.status === "gone") continue;
    const paused = isPaused(m, today);

    // ── Follow-ups (leads and members alike) ──
    for (const f of m.openFollowUps) {
      const due = indiaDay(f.dueAt);
      if (due > today) continue;
      alerts.push({ key: `follow_up_due:${f.id}`, kind: "follow_up_due", memberId: m.id, dueOn: due, data: { followUpId: f.id, followUpKind: f.kind, note: f.note } });
    }

    // ── Trials ──
    if (m.status === "trial" && m.trialEndsOn) {
      const end = dayOf(m.trialEndsOn);
      const left = daysBetween(today, end);
      if (left < 0 && -left <= RULES.alerts.trialEndedForDays) {
        alerts.push({ key: `trial_ending:${m.id}:${end}:ended`, kind: "trial_ending", memberId: m.id, dueOn: addDays(end, 1), data: { endsOn: end, ended: true } });
      } else if (left >= 0 && left <= RULES.alerts.trialEndingWithinDays && !m.hasTrialEndFollowUp) {
        alerts.push({ key: `trial_ending:${m.id}:${end}`, kind: "trial_ending", memberId: m.id, dueOn: addDays(end, -RULES.alerts.trialEndingWithinDays), data: { endsOn: end, ended: false, daysLeft: left } });
      }
    }

    if (paused) continue;

    // ── Subscriptions: renewals and dues ──
    for (const kind of ["plan", "pt"] as const) {
      const s = latest(m.subscriptions, kind);
      if (!s) continue;
      const end = dayOf(s.endsOn);
      const left = daysBetween(today, end);
      const data = { subscriptionId: s.id, name: s.name, endsOn: end, track: kind };
      if (left >= 0 && left <= RULES.atRisk.endingWithinDays && RETAINED.has(m.status)) {
        alerts.push({ key: `renewal_due:${s.id}`, kind: "renewal_due", memberId: m.id, dueOn: addDays(end, -RULES.atRisk.endingWithinDays), data: { ...data, daysLeft: left } });
        if (kind === "plan") risks.push({ memberId: m.id, rule: "ending" });
      } else if (left < 0 && -left <= RULES.alerts.renewalOverdueForDays && (RETAINED.has(m.status) || m.status === "lapsed")) {
        alerts.push({ key: `renewal_overdue:${s.id}`, kind: "renewal_overdue", memberId: m.id, dueOn: addDays(end, 1), data: { ...data, daysOver: -left } });
      }
    }
    for (const s of m.subscriptions) {
      if (s.status === "cancelled" || s.pricePaise === null) continue;
      const balance = s.pricePaise - s.paidPaise;
      if (balance <= 0) continue;
      const start = dayOf(s.startsOn);
      if (start > today) continue;
      alerts.push({ key: `dues:${s.id}`, kind: "dues", memberId: m.id, dueOn: start, data: { subscriptionId: s.id, name: s.name, balancePaise: balance, pricePaise: s.pricePaise } });
    }

    // ── Not visiting ──
    if (RETAINED.has(m.status) && attendanceDay) {
      const plan = latest(m.subscriptions, "plan");
      const candidates = [attendanceDay, indiaDay(m.createdAt)];
      if (m.lastVisitAt) candidates.push(indiaDay(m.lastVisitAt));
      if (plan && dayOf(plan.startsOn) <= today) candidates.push(dayOf(plan.startsOn));
      const since = candidates.sort().at(-1)!;
      const gap = daysBetween(since, today);
      if (gap >= RULES.atRisk.noVisitDays) {
        alerts.push({
          key: `at_risk_no_visit:${m.id}:${since}`,
          kind: "at_risk_no_visit",
          memberId: m.id,
          dueOn: addDays(since, RULES.atRisk.noVisitDays),
          data: { lastVisitOn: m.lastVisitAt ? indiaDay(m.lastVisitAt) : null, daysAway: gap },
        });
        risks.push({ memberId: m.id, rule: "no_visit" });
      }
    }
  }
  return { alerts, risks };
}
