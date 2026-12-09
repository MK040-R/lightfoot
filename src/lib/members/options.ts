import { dateOnly, isDay, showDate } from "./dates";
import { rupees } from "@/lib/memberships/money";
import { METHOD_LABEL } from "@/lib/payments/collect";

const money = (v: unknown) => rupees(Number(v) || 0);

/** Fixed choices for leads. Stored as the label text, so old rows stay readable if a choice is renamed. */
export const LEAD_SOURCES = ["Walk-in", "Phone call", "Instagram", "WhatsApp", "Referral", "Google", "Other"] as const;

export const CLOSE_REASONS = ["Not interested", "Too expensive", "Joined another gym", "No reply", "Too far", "Other"] as const;

/** Lead statuses live on the Leads screen; everything else on Members. */
export const LEAD_STATUSES = ["enquiry", "trial", "closed"] as const;

export const STATUS_LABEL: Record<string, string> = {
  enquiry: "Enquiry",
  trial: "Trial",
  active: "Member",
  at_risk: "At risk",
  lapsed: "Lapsed",
  gone: "Gone",
  paused: "Paused",
  closed: "Closed",
};

export const STATUS_VARIANT: Record<string, "default" | "good" | "warn" | "bad" | "outline"> = {
  enquiry: "outline",
  trial: "default",
  active: "good",
  at_risk: "warn",
  lapsed: "bad",
  gone: "outline",
  paused: "outline",
  closed: "outline",
};

export const FOLLOW_UP_LABEL: Record<string, string> = {
  lead_day_1: "Day 1 follow-up",
  lead_day_3: "Day 3 follow-up",
  lead_day_7: "Day 7 follow-up",
  trial_day: "Trial day",
  trial_end: "Trial ends: ask to join",
  custom: "Follow-up",
};

export function followUpLabel(kind: string): string {
  return FOLLOW_UP_LABEL[kind] ?? "Follow-up";
}

type EventData = Record<string, unknown> | null;

/** One line of member activity for an event, or null to hide it. */
export function eventText(type: string, data: EventData): string | null {
  const d = (data ?? {}) as Record<string, string | null | undefined>;
  const day = (k: string) => (d[k] && isDay(d[k]!) ? showDate(dateOnly(d[k]!)) : d[k]);
  switch (type) {
    case "member.lead_created": return `Added as a lead${d.source ? ` (${d.source})` : ""}`;
    case "member.trial_booked": return `Trial booked, ${day("from")} to ${day("to")}`;
    case "member.trial_moved": return `Trial moved to ${day("from")} to ${day("to")}`;
    case "member.lead_closed": return `Lead closed: ${d.reason}`;
    case "member.lead_reopened": return "Lead reopened";
    case "member.joined": return "Joined";
    case "member.status_changed": return `Now ${STATUS_LABEL[String(d.to)]?.toLowerCase() ?? d.to}`;
    case "membership.sold": return `Bought ${d.plan}, ${day("from")} to ${day("to")}`;
    case "membership.renewed": return `Renewed: ${d.plan}, ${day("from")} to ${day("to")}`;
    case "pt.sold": return `Bought PT: ${d.package} with ${d.trainer}`;
    case "pt.session_done": return `PT session done (${d.used} of ${d.total})`;
    case "pt.session_undone": return `PT session undone (${d.used} of ${d.total})`;
    case "pt.booked": return Number(d.sessions) > 1 ? `${d.sessions} PT sessions booked from ${day("first")} at ${d.time}` : `PT session booked for ${day("first")} at ${d.time}${d.by === "member" ? " by the member" : ""}`;
    case "pt.cancelled": return d.count != null ? `${d.count} repeat PT sessions cancelled` : `PT session ${d.when ?? ""} cancelled${d.by === "member" ? " by the member" : ""}`;
    case "pt.session_attended": return `PT session ${d.when ?? ""} done`;
    case "pt.no_show": return `Missed PT session ${d.when ?? ""} (counted)`;
    case "pt.session_reopened": return `PT session ${d.when ?? ""} unmarked`;
    case "plan.assigned": return `Given the plan ${d.plan}`;
    case "plan.removed": return "Workout plan removed";
    case "plan.workout_logged": return `Logged ${d.day}: ${d.done} of ${d.of} exercises${d.location === "home" ? " at home" : ""}`;
    case "payment.recorded": return `Paid ${money(d.amountPaise)}${d.method ? ` (${METHOD_LABEL[String(d.method)] ?? d.method})` : ""}${Number(d.duePaise) > 0 ? `, ${money(d.duePaise)} still due` : ""}`;
    case "payment.reported": return `Says they paid ${money(d.amountPaise)} by UPI (ref ${d.reference})`;
    case "payment.confirmed": return `UPI payment of ${money(d.amountPaise)} confirmed`;
    case "payment.rejected": return `UPI payment of ${money(d.amountPaise)} not received`;
    case "payment.voided": return `Payment of ${money(d.amountPaise)} undone: ${d.reason}`;
    case "subscription.cancelled": return `${d.what} cancelled: ${d.reason}`;
    case "membership.frozen": return `Frozen ${day("from")} to ${day("to")}; now ends ${day("newEnd")}`;
    case "membership.unfrozen": return `Unfrozen; now ends ${day("newEnd")}`;
    case "member.trainer_changed": return d.toName ? `Assigned to ${d.toName}` : "Trainer removed";
    case "member.details_changed": return `Details changed (${String(d.fields ?? "").replace(/,/g, ", ")})`;
    case "member.login_created": return "Login created";
    case "member.password_reset": return "Password reset";
    case "followup.added": return `Follow-up added for ${day("day")}`;
    case "followup.done": return `${followUpLabel(String(d.kind ?? ""))} done`;
    case "visit.checked_in": return d.method === "trainer" ? "Visit marked by staff" : "Checked in from the app";
    case "visit.removed": return `Check-in for ${day("day")} removed`;
    case "member.profile_changed": return `Profile changed (${String(d.fields ?? "").replace(/,/g, ", ")})${d.by === "member" ? " by the member" : ""}`;
    case "member.photo_set": return "Photo added";
    case "member.photo_removed": return "Photo removed";
    case "member.note_added": return "Note added";
    default: return null;
  }
}
