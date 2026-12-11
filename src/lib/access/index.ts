import type { Prisma } from "@/generated/prisma/client";

/**
 * Who can see and do what. One place, called by the data layer (never by screens alone).
 *   owner:   the whole gym
 *   trainer: only members assigned to them
 *   member:  only themselves
 */
export type Role = "owner" | "trainer" | "member";

export type Actor =
  | { kind: "staff"; role: "owner" | "trainer"; userId: string; gymId: string; staffId: string; name: string }
  | { kind: "member"; role: "member"; userId: string; gymId: string; memberId: string; name: string };

/** Filter for the members an actor may see. Combine with the gym-scoped client. */
export function memberScope(actor: Actor): Prisma.MemberWhereInput {
  switch (actor.role) {
    case "owner":
      return {};
    case "trainer":
      return { trainerId: actor.staffId };
    case "member":
      return { id: actor.memberId };
  }
}

/** Filter for rows that hang off a member (intakes, tests, plans, visits...). */
export function memberOwnedScope(actor: Actor): { member: Prisma.MemberWhereInput } | Record<string, never> {
  return actor.role === "owner" ? {} : { member: memberScope(actor) };
}

/** Gym-level actions, by role. Add actions here rather than checking roles in screens. */
const PERMISSIONS = {
  "gym.settings": ["owner"],
  "staff.manage": ["owner"],
  "members.import": ["owner"],
  "members.create": ["owner", "trainer"],
  "members.assignTrainer": ["owner"],
  "member.resetPassword": ["owner", "trainer"],
  "sales.view": ["owner"],
  "dashboard.view": ["owner"],
  "tests.run": ["owner", "trainer"],
  "sales.setup": ["owner"], // membership plans, PT packages, the gym's UPI ID
  "sales.sell": ["owner", "trainer"], // join, renew, add PT, record a payment (trainers: their members only)
  "sales.correct": ["owner"], // void a payment, cancel a membership
  "memberships.freeze": ["owner"],
  "pt.markSession": ["owner", "trainer"],
  "attendance.mark": ["owner", "trainer"],
  "member.notes": ["owner", "trainer"],
  "rewards.manage": ["owner"], // which rewards exist and what they cost in points
  "rewards.handOver": ["owner", "trainer"], // give a requested reward, or cancel it (trainers: their members only)
  "plans.build": ["owner", "trainer"], // workout plans: build, copy, share (edit only your own; the owner edits any)
  "plans.assign": ["owner", "trainer"], // give a plan to members (trainers: their members only)
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof PERMISSIONS;

export function can(actor: Actor, permission: Permission): boolean {
  return (PERMISSIONS[permission] as readonly Role[]).includes(actor.role);
}
