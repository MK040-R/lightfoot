import { relativeDay, showDate } from "@/lib/members/dates";
import { followUpLabel } from "@/lib/members/options";
import { rupees } from "./templates";

/** One line saying why an alert is there, from its data. Pure, shared by inbox and dashboard. */
export function describeAlert(a: { kind: string; data: unknown; dueOn: Date }, now: Date): string {
  const d = (a.data ?? {}) as Record<string, unknown>;
  const day = (s: unknown) => (typeof s === "string" ? showDate(new Date(s + "T00:00:00Z")) : "?");
  const plan = typeof d.name === "string" ? d.name : "Membership";
  const n = (k: string) => (typeof d[k] === "number" ? (d[k] as number) : 0);
  const plural = (x: number, w: string) => `${x} ${w}${x === 1 ? "" : "s"}`;
  switch (a.kind) {
    case "at_risk_no_visit":
      return d.lastVisitOn ? `No visit for ${plural(n("daysAway"), "day")}, last on ${day(d.lastVisitOn)}` : `No check-in yet, ${plural(n("daysAway"), "day")} since joining or check-ins began`;
    case "renewal_due":
      return n("daysLeft") === 0 ? `${plan} ends today` : `${plan} ends ${day(d.endsOn)}, in ${plural(n("daysLeft"), "day")}`;
    case "renewal_overdue":
      return `${plan} ended ${day(d.endsOn)}, ${plural(n("daysOver"), "day")} ago, not renewed`;
    case "dues":
      return `${typeof d.balancePaise === "number" ? rupees(d.balancePaise) : "Amount"} pending on ${plan}`;
    case "trial_ending":
      return d.ended ? `Trial ended ${day(d.endsOn)}, hasn't joined` : n("daysLeft") === 0 ? "Trial ends today" : `Trial ends ${day(d.endsOn)}`;
    case "follow_up_due": {
      const label = followUpLabel(String(d.followUpKind ?? "custom"));
      return `${label}, due ${relativeDay(a.dueOn, now)}${typeof d.note === "string" && d.note ? `: ${d.note}` : ""}`;
    }
    default:
      return "Needs a look";
  }
}
