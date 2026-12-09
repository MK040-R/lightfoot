import { describe, expect, it } from "vitest";
import { activeHref, NAV } from "@/lib/nav";
import { ICONS } from "@/components/shell/icons";

describe("navigation", () => {
  it("matches the plan: owner 11, trainer 6, member 5 items", () => {
    expect(NAV.owner.map((i) => i.label)).toEqual(["Dashboard", "Alerts", "Leads", "Members", "Schedule", "Sales", "Tests", "Plans", "Trainers", "Messages", "Settings"]);
    expect(NAV.trainer.map((i) => i.label)).toEqual(["My day", "My members", "Schedule", "Plans", "Tests", "Messages"]);
    expect(NAV.member.map((i) => i.label)).toEqual(["Home", "Plan", "Book", "Progress", "Me"]);
  });
  it("every icon exists", () => {
    for (const items of Object.values(NAV)) for (const i of items) expect(ICONS[i.icon], i.icon).toBeDefined();
  });
  it("trainers get no owner-only sections", () => {
    const hrefs = NAV.trainer.map((i) => i.href);
    for (const h of ["/gym/leads", "/gym/sales", "/gym/trainers", "/gym/settings"]) expect(hrefs).not.toContain(h);
  });
  it("highlights the deepest matching section", () => {
    expect(activeHref(NAV.owner, "/gym/members/123")).toBe("/gym/members");
    expect(activeHref(NAV.owner, "/gym")).toBe("/gym");
    expect(activeHref(NAV.member, "/me/plan")).toBe("/me/plan");
  });
});
