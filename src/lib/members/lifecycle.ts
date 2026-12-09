import { RULES } from "@/config/rules";
import { addDays, atIndiaTime, indiaDay } from "./dates";

/**
 * Lead lifecycle (BRD §7): Enquiry → Trial → Member, or Closed (and reopened).
 * Pure functions, so the rules are unit-tested without a database.
 * "mark_joined" offers Join and pay (src/lib/memberships), which turns the lead into a member.
 */
export type LeadStatus = "enquiry" | "trial" | "active" | "at_risk" | "lapsed" | "gone" | "paused" | "closed";
export type LeadAction = "book_trial" | "close" | "reopen" | "mark_joined";

const ALLOWED: Record<LeadAction, readonly LeadStatus[]> = {
  book_trial: ["enquiry", "trial"], // booking again on a trial moves its dates
  close: ["enquiry", "trial"],
  reopen: ["closed"],
  mark_joined: ["enquiry", "trial"],
};

export function canDo(action: LeadAction, status: string): boolean {
  return (ALLOWED[action] as readonly string[]).includes(status);
}

/** Which lead actions to offer for a status. */
export function actionsFor(status: string): LeadAction[] {
  return (Object.keys(ALLOWED) as LeadAction[]).filter((a) => canDo(a, status));
}

/** Follow-ups kinds created automatically; a status change clears the open ones. */
export const AUTO_KINDS = ["lead_day_1", "lead_day_3", "lead_day_7", "trial_day", "trial_end"];
export const LEAD_KINDS = ["lead_day_1", "lead_day_3", "lead_day_7"];
export const TRIAL_KINDS = ["trial_day", "trial_end"];

/** Lead follow-ups on day 1, 3 and 7 (RULES.followUps.leadDays), at 10:00 India time. */
export function leadFollowUps(createdAt: Date): { kind: string; dueAt: Date }[] {
  const day = indiaDay(createdAt);
  return RULES.followUps.leadDays.map((n) => ({ kind: `lead_day_${n}`, dueAt: atIndiaTime(addDays(day, n), 10) }));
}

/** Default last day of a trial that starts on `startDay`. */
export function defaultTrialEnd(startDay: string): string {
  return addDays(startDay, RULES.trial.defaultDays - 1);
}

/** A reminder on the trial's first morning, and an "ask to join" the day before it ends. */
export function trialFollowUps(startDay: string, endDay: string): { kind: string; dueAt: Date }[] {
  const askOn = endDay > startDay ? addDays(endDay, -1) : endDay;
  return [
    { kind: "trial_day", dueAt: atIndiaTime(startDay, 9) },
    { kind: "trial_end", dueAt: atIndiaTime(askOn, 10) },
  ];
}

export type FunnelRow = { source: string | null; status: string; trialStartsOn: Date | null };
export type FunnelLine = { source: string; leads: number; trials: number; joined: number; closed: number; open: number };

const JOINED = new Set(["active", "at_risk", "lapsed", "gone", "paused"]);

/** Leads by source: how many booked a trial, joined, closed, or are still open. Biggest source first. */
export function funnelBySource(rows: FunnelRow[]): FunnelLine[] {
  const by = new Map<string, FunnelLine>();
  for (const r of rows) {
    const source = r.source?.trim() || "Not recorded";
    const line = by.get(source) ?? { source, leads: 0, trials: 0, joined: 0, closed: 0, open: 0 };
    line.leads++;
    if (r.trialStartsOn || r.status === "trial") line.trials++;
    if (JOINED.has(r.status)) line.joined++;
    else if (r.status === "closed") line.closed++;
    else line.open++;
    by.set(source, line);
  }
  return [...by.values()].sort((a, b) => b.leads - a.leads || a.source.localeCompare(b.source));
}
