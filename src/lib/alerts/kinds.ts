/**
 * Alert kinds: labels, order and colour. Client-safe (no server imports).
 * Severity decides the inbox order: money first, then people drifting away, then reminders.
 */
export const ALERT_KINDS = ["dues", "renewal_overdue", "at_risk_no_visit", "renewal_due", "trial_ending", "follow_up_due"] as const;
export type AlertKind = (typeof ALERT_KINDS)[number];

export const ALERT_STATUSES = ["open", "snoozed", "done", "dismissed", "cleared"] as const;
export type AlertStatus = (typeof ALERT_STATUSES)[number];

export const KIND_LABEL: Record<AlertKind, string> = {
  dues: "Payment due",
  renewal_overdue: "Renewal overdue",
  at_risk_no_visit: "Not visiting",
  renewal_due: "Renewal due",
  trial_ending: "Trial ending",
  follow_up_due: "Follow-up",
};

export const KIND_VARIANT: Record<AlertKind, "bad" | "warn" | "default" | "outline"> = {
  dues: "bad",
  renewal_overdue: "bad",
  at_risk_no_visit: "warn",
  renewal_due: "warn",
  trial_ending: "default",
  follow_up_due: "outline",
};

/** Inbox tabs: each groups one or more kinds. */
export const ALERT_TABS = [
  { key: "all", label: "All", kinds: ALERT_KINDS },
  { key: "risk", label: "At risk", kinds: ["at_risk_no_visit"] },
  { key: "renewals", label: "Renewals", kinds: ["renewal_due", "renewal_overdue"] },
  { key: "dues", label: "Dues", kinds: ["dues"] },
  { key: "trials", label: "Trials", kinds: ["trial_ending"] },
  { key: "followups", label: "Follow-ups", kinds: ["follow_up_due"] },
] as const satisfies readonly { key: string; label: string; kinds: readonly AlertKind[] }[];
export type AlertTab = (typeof ALERT_TABS)[number]["key"];

export function severity(kind: string): number {
  const i = (ALERT_KINDS as readonly string[]).indexOf(kind);
  return i < 0 ? ALERT_KINDS.length : i;
}

export function isAlertKind(s: string): s is AlertKind {
  return (ALERT_KINDS as readonly string[]).includes(s);
}
