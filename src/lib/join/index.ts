import "server-only";
import { z } from "zod";
import type { PrismaClient } from "@/generated/prisma/client";
import { forGym, type GymDb } from "@/lib/db/scoped";
import type { Actor } from "@/lib/access";
import { recordEvent } from "@/lib/events";
import { MEMBER_PASSWORD_MIN, normalizeIndianPhone } from "@/lib/auth/phone";
import { MemberAccountError, setMemberPassword } from "@/lib/auth/member-accounts";

/**
 * Self sign-up from the gym's QR code or link (/join/<gym-slug>).
 *
 * There is no signed-in gym yet, so this module is the one place that reads a gym by its public
 * slug with the bare client; everything after that goes through the gym-scoped client.
 *
 * No one-time codes yet (decided 8 Dec 2026), so the phone number is not proven. To stop someone
 * claiming another person's record with their number, a record that already holds health or
 * test data can't be claimed here: the trainer sets that member's password instead.
 */

export type JoinGym = { id: string; name: string; slug: string; whatsappNumber?: string | null };

export function findGymBySlug(prisma: PrismaClient, slug: string): Promise<JoinGym | null> {
  return prisma.gym.findUnique({ where: { slug }, select: { id: true, name: true, slug: true, whatsappNumber: true } });
}

export const signUpSchema = z.object({
  name: z.string().trim().min(2, "Enter your name").max(80, "That name is too long"),
  phone: z.string().trim().min(1, "Enter your phone number"),
  password: z.string().min(MEMBER_PASSWORD_MIN, `Use at least ${MEMBER_PASSWORD_MIN} characters for your password`).max(72),
});

export type JoinOutcome =
  | { ok: true; memberId: string; phone: string; created: boolean }
  | { ok: false; reason: "invalid" | "has_login" | "ask_trainer"; message: string };

const HAS_LOGIN = "This number already has a Lightfoot login. Sign in with your password to join.";
const ASK_TRAINER = "Your gym already has your details. Ask your trainer to set up your login, then sign in.";

const memberActor = (gymId: string, m: { id: string; name: string }, userId = ""): Actor => ({
  kind: "member", role: "member", userId, gymId, memberId: m.id, name: m.name,
});

/** A record holding health or test data can only get a login through the trainer. */
async function claimable(db: GymDb, memberId: string) {
  const [intakes, tests] = await Promise.all([
    db.intake.count({ where: { memberId } }),
    db.testSession.count({ where: { memberId } }),
  ]);
  return intakes === 0 && tests === 0;
}

/** Find the gym's record for this phone, or make a new enquiry. Returns null if it can't be claimed. */
async function findOrCreateMember(db: GymDb, gymId: string, phone: string, name: string, userId: string | null) {
  const existing = await db.member.findFirst({ where: { phone } });
  if (existing) {
    if (existing.userId && existing.userId === userId) return { member: existing, created: false, linked: false };
    if (existing.userId || !(await claimable(db, existing.id))) return null;
    if (userId) await db.member.update({ where: { id: existing.id }, data: { userId } });
    return { member: existing, created: false, linked: Boolean(userId) };
  }
  const member = await db.member.create({ data: { gymId, name, phone, status: "enquiry", source: "QR / link", userId } });
  await recordEvent(db, gymId, { type: "member.self_signup", subjectType: "member", subjectId: member.id, actorId: userId, data: { source: "QR / link" } });
  // The owner's "Where leads come from" funnel counts this event (leads stream, PR #4).
  await recordEvent(db, gymId, { type: "member.lead_created", subjectType: "member", subjectId: member.id, actorId: userId, data: { source: "QR / link" } });
  return { member, created: true, linked: false };
}

/** New person: make (or claim) their member record and give it a login with their password. */
export async function selfSignUp(
  prisma: PrismaClient,
  gym: JoinGym,
  raw: { name: unknown; phone: unknown; password: unknown },
  admin?: Parameters<typeof setMemberPassword>[3],
): Promise<JoinOutcome> {
  const parsed = signUpSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, reason: "invalid", message: parsed.error.issues[0]!.message };
  const phone = normalizeIndianPhone(parsed.data.phone);
  if (!phone) return { ok: false, reason: "invalid", message: "Enter a 10-digit Indian mobile number." };

  if (await prisma.user.findUnique({ where: { phone }, select: { id: true } })) {
    return { ok: false, reason: "has_login", message: HAS_LOGIN };
  }

  const db = forGym(prisma, gym.id);
  const found = await findOrCreateMember(db, gym.id, phone, parsed.data.name, null);
  if (!found) return { ok: false, reason: "ask_trainer", message: ASK_TRAINER };

  try {
    await setMemberPassword({ actor: memberActor(gym.id, found.member), db }, found.member.id, parsed.data.password, admin);
  } catch (e) {
    if (e instanceof MemberAccountError) return { ok: false, reason: "invalid", message: "We couldn't set up your login. Try again, or ask your trainer." };
    throw e;
  }
  return { ok: true, memberId: found.member.id, phone, created: found.created };
}

/** Someone already signed in (a member of another gym) joins this gym with the same login. */
export async function joinWithLogin(prisma: PrismaClient, gym: JoinGym, userId: string): Promise<JoinOutcome> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user?.phone) {
    return { ok: false, reason: "invalid", message: "You're signed in with a staff login. Sign out, then join with your phone number." };
  }
  const db = forGym(prisma, gym.id);
  const found = await findOrCreateMember(db, gym.id, user.phone, user.name ?? "Member", userId);
  if (!found) return { ok: false, reason: "ask_trainer", message: ASK_TRAINER };
  if (found.linked) {
    await recordEvent(db, gym.id, { type: "member.login_linked", subjectType: "member", subjectId: found.member.id, actorId: userId });
  }
  return { ok: true, memberId: found.member.id, phone: user.phone, created: found.created };
}

/** Is this signed-in user already a member of the gym? */
export async function isMemberOf(prisma: PrismaClient, gymId: string, userId: string) {
  return Boolean(await prisma.member.findFirst({ where: { gymId, userId }, select: { id: true } }));
}

