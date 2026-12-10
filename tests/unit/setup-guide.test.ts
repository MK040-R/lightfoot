import { describe, expect, it } from "vitest";
import { SETUP_STEPS, isBlank, isStep, neighbours, stepStates, type SetupFacts } from "@/lib/gym-setup/steps";
import { draftProblems, trainerLoginText, trainersFromGrid, trainersFromText, EMPTY_TRAINER } from "@/lib/import/trainers";
import { rupeesToPaise } from "@/lib/gym-setup/finish";

const blank: SetupFacts = { address: false, hours: false, pin: false, brand: false, plans: 0, packages: 0, upi: false, trainers: 0, equipment: 0, members: 0, whatsapp: false, rewards: 0, doneAt: null };

describe("setup guide steps", () => {
  it("runs in a fixed order ending with go live", () => {
    expect(SETUP_STEPS.map((s) => s.id)).toEqual(["gym", "brand", "plans", "payments", "whatsapp", "trainers", "equipment", "members", "rewards", "live"]);
    expect(neighbours("gym")).toMatchObject({ prev: null, next: { id: "brand" } });
    expect(neighbours("live")).toMatchObject({ prev: { id: "rewards" }, next: null });
    expect(isStep("plans")).toBe(true);
    expect(isStep("brand-new")).toBe(false);
  });

  it("marks steps done from the gym's data", () => {
    expect(stepStates(blank).every((s) => !s.done)).toBe(true);
    expect(isBlank(blank)).toBe(true);
    const f = { ...blank, address: true, hours: true, plans: 4, packages: 1, trainers: 2, members: 120 };
    const s = Object.fromEntries(stepStates(f).map((x) => [x.id, x]));
    expect(s.gym!.done).toBe(true);
    expect(s.gym!.summary).toMatch(/map pin/);
    expect(s.plans!.summary).toBe("4 plans, 1 PT package");
    expect(s.payments!.done).toBe(false);
    expect(s.trainers!.summary).toBe("2 trainers added");
    expect(s.members!.summary).toBe("120 members in the app");
    expect(s.live!.done).toBe(false);
    expect(isBlank(f)).toBe(false);
    expect(stepStates({ ...f, doneAt: new Date() }).find((x) => x.id === "live")!.done).toBe(true);
  });

  it("counts the WhatsApp number and active rewards", () => {
    const s = Object.fromEntries(stepStates({ ...blank, whatsapp: true, rewards: 3 }).map((x) => [x.id, x]));
    expect(s.whatsapp!.done).toBe(true);
    expect(s.rewards!.summary).toBe("3 rewards on offer");
    expect(isBlank({ ...blank, rewards: 1 })).toBe(false);
  });

  it("only counts address with hours as gym details", () => {
    expect(stepStates({ ...blank, address: true }).find((x) => x.id === "gym")!.done).toBe(false);
  });
});

describe("trainer list", () => {
  it("reads a pasted Excel range with a header row, any column order", () => {
    const text = "Mobile\tTrainer name\tEmail ID\tPT rate\tSpeciality\n98765 43210\tRohit Kale\trohit@gmail.com\t₹800\tStrength\n\t Aditi Joshi \taditi@gmail.com\t\tYoga";
    expect(trainersFromText(text)).toEqual([
      { name: "Rohit Kale", email: "rohit@gmail.com", phone: "98765 43210", ptPrice: "800", specialities: "Strength" },
      { name: "Aditi Joshi", email: "aditi@gmail.com", phone: "", ptPrice: "", specialities: "Yoga" },
    ]);
  });

  it("places cells by their shape when there is no header", () => {
    expect(trainersFromText("Imran Shaikh, imran@yahoo.in, 9123456789, 1200, Boxing, HIIT")).toEqual([
      { name: "Imran Shaikh", email: "imran@yahoo.in", phone: "9123456789", ptPrice: "1200", specialities: "Boxing, HIIT" },
    ]);
  });

  it("reads an uploaded sheet with numbers and blank rows", () => {
    const grid = [["Name", "Email", "Phone"], [null, null, null], ["Sneha Patil", "sneha@gmail.com", 9876501234]];
    expect(trainersFromGrid(grid)).toEqual([{ ...EMPTY_TRAINER, name: "Sneha Patil", email: "sneha@gmail.com", phone: "9876501234" }]);
  });

  it("flags rows the server would refuse", () => {
    expect(draftProblems({ ...EMPTY_TRAINER, name: "R", email: "rohit", phone: "123", ptPrice: "eight hundred" })).toEqual({
      name: "Enter a name", email: "Not an email", phone: "Not a 10-digit mobile", ptPrice: "Numbers only",
    });
    expect(draftProblems({ ...EMPTY_TRAINER, name: "Rohit", email: "rohit@gmail.com" })).toEqual({});
  });

  it("writes the login message", () => {
    // Generated so no password-like literal sits in the repo (secret scanners flag those).
    const pw = Math.random().toString(36).slice(2, 12);
    const t = trainerLoginText({ name: "Rohit Kale", email: "rohit@gmail.com", password: pw }, "Iron Republic", "https://lightfoot.vercel.app");
    expect(t).toContain("Hi Rohit, your Lightfoot login for Iron Republic:");
    expect(t).toContain("https://lightfoot.vercel.app/login?as=staff");
    expect(t).toContain(`Password: ${pw}`);
  });
});

describe("starter prices", () => {
  it.each([["1500", 150000], ["₹1,500", 150000], ["Rs. 4000", 400000], ["999.50", 99950], ["", null], ["fifteen", null]])("%s", (s, v) => {
    expect(rupeesToPaise(s)).toBe(v);
  });
});
