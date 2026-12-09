import { showDate } from "@/lib/members/dates";
import { firstName, followUpText } from "@/lib/members/whatsapp";
import { ALERT_KINDS, type AlertKind } from "./kinds";

/**
 * Prefilled WhatsApp text per alert kind. The owner can replace any of them (Messages → Templates);
 * a replacement is stored in `templates` under the key "alert.<kind>". Placeholders:
 *   {name} first name · {gym} gym name · {trainer} trainer's first name · {plan} plan or package
 *   {date} end or trial date · {amount} amount due · {days} days away / left / overdue
 * Follow-ups keep their own per-kind text (lib/members/whatsapp) unless the owner sets one.
 */
export const PLACEHOLDERS = ["name", "gym", "trainer", "plan", "date", "amount", "days"] as const;
export type TemplateVars = Partial<Record<(typeof PLACEHOLDERS)[number], string>>;

export const DEFAULT_TEMPLATES: Record<AlertKind, string> = {
  at_risk_no_visit:
    "Hi {name}, we've missed you at {gym} this week! Everything okay? Your plan is waiting, and {trainer} can adjust it if your schedule changed. When can we expect you?",
  renewal_due:
    "Hi {name}, your {plan} at {gym} ends on {date}. Renew now to keep your plan and progress going. Reply here and I'll help you with it.",
  renewal_overdue:
    "Hi {name}, your {plan} at {gym} ended on {date}. We'd love to have you back; reply and I'll share the renewal options.",
  dues:
    "Hi {name}, a gentle reminder from {gym}: {amount} is pending for your {plan}. You can pay at the desk or reply here for UPI details. Thank you!",
  trial_ending:
    "Hi {name}, your trial at {gym} ends on {date}. Want to continue? I can walk you through the membership options.",
  follow_up_due: "Hi {name}, this is {gym}.",
};

export const TEMPLATE_KEY = (kind: AlertKind) => `alert.${kind}`;

export function fill(template: string, vars: TemplateVars): string {
  return template.replace(/\{(\w+)\}/g, (all, k: string) => (vars as Record<string, string | undefined>)[k] ?? all).replace(/\s+([,.!?])/g, "$1");
}

export function rupees(paise: number): string {
  return "₹" + (paise / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 });
}

type AlertLike = { kind: string; data: unknown };

/** Values for the placeholders, from an alert's data and its member. */
export function varsFor(alert: AlertLike, member: { name: string; trainerName?: string | null }, gymName: string): TemplateVars {
  const d = (alert.data ?? {}) as Record<string, unknown>;
  const day = (s: unknown) => (typeof s === "string" ? showDate(new Date(s + "T00:00:00Z")) : undefined);
  const days = d.daysAway ?? d.daysLeft ?? d.daysOver;
  return {
    name: firstName(member.name),
    gym: gymName,
    trainer: member.trainerName ? firstName(member.trainerName) : "your trainer",
    plan: typeof d.name === "string" ? d.name : "membership",
    date: day(d.endsOn),
    amount: typeof d.balancePaise === "number" ? rupees(d.balancePaise) : undefined,
    days: typeof days === "number" ? String(days) : undefined,
  };
}

/** The message for an alert: the gym's own template if set, else the default. */
export function alertMessage(alert: AlertLike, member: { name: string; trainerName?: string | null }, gymName: string, overrides: Map<string, string>): string {
  const kind = (ALERT_KINDS as readonly string[]).includes(alert.kind) ? (alert.kind as AlertKind) : "follow_up_due";
  const own = overrides.get(TEMPLATE_KEY(kind));
  if (!own && kind === "follow_up_due") {
    const d = (alert.data ?? {}) as Record<string, unknown>;
    return followUpText(String(d.followUpKind ?? "custom"), member, gymName);
  }
  return fill(own ?? DEFAULT_TEMPLATES[kind], varsFor(alert, member, gymName));
}
