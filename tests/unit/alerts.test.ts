import { describe, expect, it } from "vitest";
import { evaluate, type MemberSnap, type SubscriptionSnap } from "@/lib/alerts/rules";
import { alertMessage, fill, DEFAULT_TEMPLATES } from "@/lib/alerts/templates";
import { describeAlert } from "@/lib/alerts/describe";
import { severity } from "@/lib/alerts/kinds";
import { dailyCounts, delta, parseRange, periods } from "@/lib/dashboard/metrics";

const NOW = new Date("2026-12-20T06:00:00Z"); // 20 Dec, 11:30 India time
const d = (day: string) => new Date(day + "T00:00:00Z");
const at = (day: string, hh = 10) => new Date(Date.parse(day + "T00:00:00Z") + (hh * 60 - 330) * 60_000);

function member(over: Partial<MemberSnap> = {}): MemberSnap {
  return {
    id: "m1", name: "Asha Rao", status: "active", createdAt: at("2026-10-01"), trialEndsOn: null, pausedUntil: null,
    lastVisitAt: at("2026-12-19"), subscriptions: [], openFollowUps: [], hasTrialEndFollowUp: false, ...over,
  };
}
function sub(over: Partial<SubscriptionSnap> = {}): SubscriptionSnap {
  return { id: "s1", kind: "plan", name: "Monthly", startsOn: d("2026-11-25"), endsOn: d("2027-01-24"), status: "active", pricePaise: 150000, paidPaise: 150000, ...over };
}
const run = (members: MemberSnap[], attendanceSince: Date | null = at("2026-11-01")) => evaluate({ attendanceSince, members }, NOW);
const kinds = (r: ReturnType<typeof run>) => r.alerts.map((a) => a.kind).sort();

describe("alert rules", () => {
  it("a regular, paid-up member raises nothing", () => {
    expect(run([member({ subscriptions: [sub()] })])).toEqual({ alerts: [], risks: [] });
  });

  it("no visit for 7 days: alert and at-risk flag; 6 days: nothing", () => {
    const r = run([member({ lastVisitAt: at("2026-12-13") })]);
    expect(kinds(r)).toEqual(["at_risk_no_visit"]);
    expect(r.alerts[0]).toMatchObject({ key: "at_risk_no_visit:m1:2026-12-13", dueOn: "2026-12-20", data: { daysAway: 7, lastVisitOn: "2026-12-13" } });
    expect(r.risks).toEqual([{ memberId: "m1", rule: "no_visit" }]);
    expect(run([member({ lastVisitAt: at("2026-12-14") })]).alerts).toEqual([]);
  });

  it("nobody is 'not visiting' before the gym records any check-ins", () => {
    expect(run([member({ lastVisitAt: null })], null).alerts).toEqual([]);
  });

  it("the absence clock starts at the latest of check-ins starting, joining, plan start and last visit", () => {
    expect(run([member({ lastVisitAt: null })], at("2026-12-15")).alerts).toEqual([]); // check-ins began 5 days ago
    const r = run([member({ lastVisitAt: null })], at("2026-12-10"));
    expect(r.alerts[0]).toMatchObject({ kind: "at_risk_no_visit", data: { lastVisitOn: null, daysAway: 10 } });
    expect(run([member({ lastVisitAt: null, subscriptions: [sub({ startsOn: d("2026-12-16") })] })], at("2026-12-01")).alerts).toEqual([]);
  });

  it("paused members raise no retention alerts", () => {
    expect(run([member({ status: "paused", lastVisitAt: at("2026-11-01") })]).alerts).toEqual([]);
    expect(run([member({ pausedUntil: d("2026-12-31"), lastVisitAt: at("2026-11-01"), subscriptions: [sub({ endsOn: d("2026-12-22") })] })]).alerts).toEqual([]);
  });

  it("membership ending within 7 days with nothing after it: renewal due and the 'ending' risk", () => {
    const r = run([member({ subscriptions: [sub({ endsOn: d("2026-12-27") })] })]);
    expect(kinds(r)).toEqual(["renewal_due"]);
    expect(r.alerts[0]).toMatchObject({ key: "renewal_due:s1", dueOn: "2026-12-20", data: { daysLeft: 7, endsOn: "2026-12-27", track: "plan" } });
    expect(r.risks).toEqual([{ memberId: "m1", rule: "ending" }]);
    expect(run([member({ subscriptions: [sub({ endsOn: d("2026-12-28") })] })]).alerts).toEqual([]);
  });

  it("a renewal already bought (a later subscription) clears renewal due", () => {
    const r = run([member({ subscriptions: [sub({ endsOn: d("2026-12-22") }), sub({ id: "s2", startsOn: d("2026-12-23"), endsOn: d("2027-01-22") })] })]);
    expect(r.alerts).toEqual([]);
    expect(r.risks).toEqual([]);
  });

  it("PT packages alert renewal too, but don't make the member at risk", () => {
    const r = run([member({ subscriptions: [sub(), sub({ id: "p1", kind: "pt", name: "PT 12", endsOn: d("2026-12-22") })] })]);
    expect(r.alerts.map((a) => a.key)).toEqual(["renewal_due:p1"]);
    expect(r.risks).toEqual([]);
  });

  it("ended and not renewed: overdue for 30 days, then quiet (win-back's job)", () => {
    expect(kinds(run([member({ status: "lapsed", subscriptions: [sub({ endsOn: d("2026-12-10") })] })]))).toEqual(["renewal_overdue"]);
    expect(run([member({ status: "lapsed", subscriptions: [sub({ endsOn: d("2026-11-19") })] })]).alerts).toEqual([]);
  });

  it("dues: price minus payments on a started, non-cancelled subscription", () => {
    const r = run([member({ subscriptions: [sub({ paidPaise: 50000 })] })]);
    expect(r.alerts).toEqual([expect.objectContaining({ key: "dues:s1", kind: "dues", data: expect.objectContaining({ balancePaise: 100000 }) })]);
    expect(run([member({ subscriptions: [sub({ paidPaise: 50000, startsOn: d("2026-12-25"), endsOn: d("2027-01-25") })] })]).alerts.filter((a) => a.kind === "dues")).toEqual([]);
    expect(run([member({ subscriptions: [sub({ paidPaise: 0, status: "cancelled" })] })]).alerts).toEqual([]);
  });

  it("trials: ending soon only without a 'trial ends' follow-up; ended and not joined always", () => {
    const t = (over: Partial<MemberSnap>) => member({ status: "trial", lastVisitAt: null, ...over });
    expect(kinds(run([t({ trialEndsOn: d("2026-12-22") })]))).toEqual(["trial_ending"]);
    expect(run([t({ trialEndsOn: d("2026-12-22"), hasTrialEndFollowUp: true })]).alerts).toEqual([]);
    expect(run([t({ trialEndsOn: d("2026-12-23") })]).alerts).toEqual([]);
    const ended = run([t({ trialEndsOn: d("2026-12-18"), hasTrialEndFollowUp: true })]);
    expect(ended.alerts[0]).toMatchObject({ key: "trial_ending:m1:2026-12-18:ended", data: { ended: true } });
    expect(run([t({ trialEndsOn: d("2026-12-12") })]).alerts).toEqual([]);
  });

  it("follow-ups due today or earlier; tomorrow's wait", () => {
    const r = run([member({ status: "enquiry", lastVisitAt: null, openFollowUps: [
      { id: "f1", kind: "lead_day_3", dueAt: at("2026-12-20", 10), note: null },
      { id: "f2", kind: "lead_day_7", dueAt: at("2026-12-21", 10), note: null },
    ] })]);
    expect(r.alerts.map((a) => a.key)).toEqual(["follow_up_due:f1"]);
  });

  it("closed and gone people raise nothing", () => {
    expect(run([member({ status: "gone", lastVisitAt: at("2026-10-01") }), member({ id: "m2", status: "closed", openFollowUps: [{ id: "f", kind: "custom", dueAt: at("2026-12-01"), note: null }] })]).alerts).toEqual([]);
  });

  it("money comes first in the inbox", () => {
    expect(severity("dues")).toBeLessThan(severity("at_risk_no_visit"));
    expect(severity("at_risk_no_visit")).toBeLessThan(severity("follow_up_due"));
  });
});

describe("WhatsApp templates", () => {
  const gym = "Iron Republic";
  it("fills placeholders from the alert", () => {
    const msg = alertMessage({ kind: "dues", data: { name: "Quarterly", balancePaise: 250050 } }, { name: "Priya Deshmukh" }, gym, new Map());
    expect(msg).toBe("Hi Priya, a gentle reminder from Iron Republic: ₹2,500.5 is pending for your Quarterly. You can pay at the desk or reply here for UPI details. Thank you!");
  });
  it("uses the gym's own text when set, leaving unknown placeholders visible", () => {
    const own = new Map([["alert.renewal_due", "Hey {name}, {plan} ends {date}. {oops}"]]);
    expect(alertMessage({ kind: "renewal_due", data: { name: "Monthly", endsOn: "2026-12-27" } }, { name: "Asha Rao" }, gym, own)).toBe("Hey Asha, Monthly ends 27 Dec. {oops}");
  });
  it("follow-ups keep their per-kind lead text", () => {
    expect(alertMessage({ kind: "follow_up_due", data: { followUpKind: "lead_day_3" } }, { name: "Ravi K" }, gym, new Map())).toContain("free trial and movement test");
  });
  it("names the trainer, or 'your trainer'", () => {
    expect(alertMessage({ kind: "at_risk_no_visit", data: {} }, { name: "A B", trainerName: "Sneha Patil" }, gym, new Map())).toContain("Sneha can adjust");
    expect(fill(DEFAULT_TEMPLATES.at_risk_no_visit, { name: "A", gym })).toContain("{trainer}");
  });
  it("describes each alert in one line", () => {
    expect(describeAlert({ kind: "renewal_overdue", data: { name: "Monthly", endsOn: "2026-12-10", daysOver: 10 }, dueOn: d("2026-12-11") }, NOW)).toBe("Monthly ended 10 Dec, 10 days ago, not renewed");
    expect(describeAlert({ kind: "at_risk_no_visit", data: { daysAway: 1, lastVisitOn: null }, dueOn: d("2026-12-20") }, NOW)).toContain("1 day ");
  });
});

describe("dashboard metrics", () => {
  it("periods are India days, the previous one right before", () => {
    const p = periods(7, NOW);
    expect(p).toMatchObject({ firstDay: "2026-12-14", lastDay: "2026-12-20" });
    expect(p.from.toISOString()).toBe("2026-12-13T18:30:00.000Z");
    expect(p.prevTo).toEqual(p.from);
    expect(p.to.getTime() - p.from.getTime()).toBe(7 * 86_400_000);
  });
  it("counts per day with zeros, by India day", () => {
    const out = dailyCounts([at("2026-12-14", 23), at("2026-12-15", 1), at("2026-12-15", 9), at("2026-12-01")], "2026-12-14", 3);
    expect(out).toEqual([{ day: "2026-12-14", n: 1 }, { day: "2026-12-15", n: 2 }, { day: "2026-12-16", n: 0 }]);
  });
  it("change in percent, none against zero", () => {
    expect(delta(12, 8)).toEqual({ now: 12, before: 8, change: 50 });
    expect(delta(3, 0).change).toBeNull();
    expect(parseRange("7")).toBe(7);
    expect(parseRange("13")).toBe(30);
  });
});
