/**
 * The owner's setup guide, in order. Each step is a page at /gym/setup/<id>. Shared by the
 * guide, the Settings checklist and the dashboard card, so they never disagree.
 */
export const SETUP_STEPS = [
  { id: "gym", title: "Gym details", why: "Address, phone, opening hours and the map pin that check-in uses." },
  { id: "brand", title: "Logo and colour", why: "Your logo and colour on every screen your members see. Lightfoot stays in the background." },
  { id: "plans", title: "Plans and prices", why: "What members pay for: memberships and PT packages." },
  { id: "payments", title: "Getting paid", why: "Your UPI ID, so members can pay you by scanning a QR." },
  { id: "whatsapp", title: "WhatsApp number", why: "The number members message you on. Every \"WhatsApp us\" button opens a chat with it." },
  { id: "trainers", title: "Trainers", why: "Each trainer gets a login and sees only their own members." },
  { id: "equipment", title: "Equipment", why: "Workout plans only use what your floor has." },
  { id: "members", title: "Members", why: "Bring in your member list from Excel." },
  { id: "rewards", title: "Check-in rewards", why: "Members earn a point for every day they check in. Pick what the points get them." },
  { id: "live", title: "Go live", why: "Put up the QR posters and tell your members and trainers." },
] as const;

export type SetupStepId = (typeof SETUP_STEPS)[number]["id"];
export type StepState = { id: SetupStepId; title: string; why: string; done: boolean; summary: string };

export const isStep = (s: string): s is SetupStepId => SETUP_STEPS.some((x) => x.id === s);

export function stepIndex(id: SetupStepId) {
  return SETUP_STEPS.findIndex((s) => s.id === id);
}

export function neighbours(id: SetupStepId) {
  const i = stepIndex(id);
  return { prev: SETUP_STEPS[i - 1] ?? null, next: SETUP_STEPS[i + 1] ?? null };
}

export type SetupFacts = {
  address: boolean;
  hours: boolean;
  pin: boolean;
  brand: boolean;
  plans: number;
  packages: number;
  upi: boolean;
  trainers: number;
  equipment: number;
  members: number;
  whatsapp: boolean;
  rewards: number;
  doneAt: Date | null;
};

const n = (k: number, one: string, many = `${one}s`) => `${k} ${k === 1 ? one : many}`;

/** Pure: turns counts into step states. The "go live" step is done when the owner finishes the guide. */
export function stepStates(f: SetupFacts): StepState[] {
  const by: Record<SetupStepId, { done: boolean; summary: string }> = {
    gym: {
      done: f.address && f.hours,
      summary: f.address && f.hours ? (f.pin ? "Address, hours and map pin set" : "Set. Add the map pin for check-in") : "Address and hours to fill in",
    },
    brand: { done: f.brand, summary: f.brand ? "Logo or colour set" : "Using the default look" },
    plans: {
      done: f.plans > 0,
      summary: f.plans ? `${n(f.plans, "plan")}${f.packages ? `, ${n(f.packages, "PT package")}` : ""}` : "No plans yet",
    },
    payments: { done: f.upi, summary: f.upi ? "UPI QR on" : "No UPI ID yet" },
    trainers: { done: f.trainers > 0, summary: f.trainers ? `${n(f.trainers, "trainer")} added` : "No trainers yet" },
    equipment: { done: f.equipment > 0, summary: f.equipment ? `${n(f.equipment, "item")} ticked` : "Nothing ticked yet" },
    members: { done: f.members > 0, summary: f.members ? `${n(f.members, "member")} in the app` : "No members yet" },
    whatsapp: { done: f.whatsapp, summary: f.whatsapp ? "Number set" : "No number yet" },
    rewards: { done: f.rewards > 0, summary: f.rewards ? `${n(f.rewards, "reward")} on offer` : "No rewards yet" },
    live: { done: f.doneAt !== null, summary: f.doneAt ? "Done" : "Posters, join link, trainer logins" },
  };
  return SETUP_STEPS.map((s) => ({ ...s, ...by[s.id] }));
}

/** A brand new gym: nothing filled in at all. Such owners are sent straight into the guide. */
export function isBlank(f: SetupFacts) {
  return !f.address && !f.hours && !f.brand && !f.plans && !f.upi && !f.trainers && !f.equipment && !f.members && !f.whatsapp && !f.rewards;
}
