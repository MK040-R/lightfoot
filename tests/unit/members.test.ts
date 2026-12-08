import { describe, expect, it } from "vitest";
import { addDays, atIndiaTime, endOfIndiaDay, indiaDay, isDay, relativeDay } from "@/lib/members/dates";
import { actionsFor, canDo, defaultTrialEnd, funnelBySource, leadFollowUps, trialFollowUps } from "@/lib/members/lifecycle";
import { eventText } from "@/lib/members/options";
import { suggestPassword } from "@/lib/members/password";
import { formatPhone } from "@/lib/members/format";
import { followUpText, loginText, waLink } from "@/lib/members/whatsapp";

describe("India-time dates", () => {
  it("uses the India calendar day, not the UTC one", () => {
    expect(indiaDay(new Date("2026-12-08T19:00:00Z"))).toBe("2026-12-09"); // 00:30 IST
    expect(indiaDay(new Date("2026-12-08T18:00:00Z"))).toBe("2026-12-08"); // 23:30 IST
  });
  it("schedules at India clock time", () => {
    expect(atIndiaTime("2026-12-09", 10).toISOString()).toBe("2026-12-09T04:30:00.000Z");
    expect(endOfIndiaDay(new Date("2026-12-08T10:00:00Z")).toISOString()).toBe("2026-12-08T18:30:00.000Z");
  });
  it("adds days across months", () => expect(addDays("2026-12-30", 3)).toBe("2027-01-02"));
  it("validates days", () => {
    expect(isDay("2026-12-09")).toBe(true);
    expect(isDay("2026-02-30")).toBe(false);
    expect(isDay("9 Dec")).toBe(false);
  });
  it("says today, yesterday, in n days", () => {
    const now = new Date("2026-12-08T06:00:00Z");
    expect(relativeDay(new Date("2026-12-08T17:00:00Z"), now)).toBe("today");
    expect(relativeDay(new Date("2026-12-07T06:00:00Z"), now)).toBe("yesterday");
    expect(relativeDay(new Date("2026-12-05T06:00:00Z"), now)).toBe("3 days ago");
    expect(relativeDay(new Date("2026-12-10T06:00:00Z"), now)).toBe("in 2 days");
  });
});

describe("lead lifecycle", () => {
  it("offers the right actions per status", () => {
    expect(actionsFor("enquiry")).toEqual(["book_trial", "close", "mark_joined"]);
    expect(actionsFor("trial")).toEqual(["book_trial", "close", "mark_joined"]);
    expect(actionsFor("closed")).toEqual(["reopen"]);
    expect(actionsFor("active")).toEqual([]);
    expect(canDo("reopen", "active")).toBe(false);
  });

  it("follows up on day 1, 3 and 7 at 10:00 India time", () => {
    const f = leadFollowUps(new Date("2026-12-08T15:00:00Z")); // 20:30 IST on 8 Dec
    expect(f.map((x) => x.kind)).toEqual(["lead_day_1", "lead_day_3", "lead_day_7"]);
    expect(f.map((x) => x.dueAt.toISOString())).toEqual([
      "2026-12-09T04:30:00.000Z", "2026-12-11T04:30:00.000Z", "2026-12-15T04:30:00.000Z",
    ]);
  });

  it("a trial lasts 7 days by default; reminders on the first morning and the day before it ends", () => {
    expect(defaultTrialEnd("2026-12-10")).toBe("2026-12-16");
    const f = trialFollowUps("2026-12-10", "2026-12-16");
    expect(f).toEqual([
      { kind: "trial_day", dueAt: atIndiaTime("2026-12-10", 9) },
      { kind: "trial_end", dueAt: atIndiaTime("2026-12-15", 10) },
    ]);
    expect(trialFollowUps("2026-12-10", "2026-12-10")[1]!.dueAt).toEqual(atIndiaTime("2026-12-10", 10));
  });

  it("counts the funnel by source", () => {
    const d = new Date();
    const lines = funnelBySource([
      { source: "Instagram", status: "active", trialStartsOn: d },
      { source: "Instagram", status: "closed", trialStartsOn: null },
      { source: "Instagram", status: "trial", trialStartsOn: d },
      { source: "Walk-in", status: "enquiry", trialStartsOn: null },
      { source: null, status: "at_risk", trialStartsOn: null },
    ]);
    expect(lines[0]).toEqual({ source: "Instagram", leads: 3, trials: 2, joined: 1, closed: 1, open: 1 });
    expect(lines.find((l) => l.source === "Not recorded")).toMatchObject({ leads: 1, joined: 1 });
  });
});

describe("one-tap messages and helpers", () => {
  it("builds a wa.me link without the plus", () => {
    expect(waLink("+919822041187", "Hi there & welcome")).toBe("https://wa.me/919822041187?text=Hi%20there%20%26%20welcome");
  });
  it("uses the first name and gym", () => {
    expect(followUpText("lead_day_1", { name: "Priya Deshmukh" }, "Iron Republic")).toMatch(/^Hi Priya, thanks for asking about Iron Republic/);
    expect(loginText({ name: "Priya D", phone: "+919822041187" }, "plank-0042", "Iron Republic", "https://app.example")).toBe(
      "Hi Priya, your Iron Republic app login:\nPhone: 9822041187\nPassword: plank-0042\nOpen: https://app.example/login",
    );
  });
  it("suggests readable passwords of at least 6 characters", () => {
    for (let i = 0; i < 20; i++) expect(suggestPassword()).toMatch(/^[a-z]+-\d{4}$/);
  });
  it("formats Indian numbers", () => {
    expect(formatPhone("+919822041187")).toBe("98220 41187");
    expect(formatPhone("+14155550100")).toBe("+14155550100");
  });
  it("describes events for the activity list", () => {
    expect(eventText("member.lead_closed", { reason: "Too far" })).toBe("Lead closed: Too far");
    expect(eventText("member.trainer_changed", { toName: "Sneha" })).toBe("Assigned to Sneha");
    expect(eventText("something.else", {})).toBeNull();
  });
});

describe("activity dates", () => {
  it("shows event days as '9 Dec'", () => {
    expect(eventText("member.trial_booked", { from: "2026-12-09", to: "2026-12-15" })).toBe("Trial booked, 9 Dec to 15 Dec");
  });
});
