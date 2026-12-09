import "server-only";
import { z } from "zod";
import { can, type Actor } from "@/lib/access";
import type { GymDb } from "@/lib/db/scoped";
import { prisma } from "@/lib/db/client";
import { recordEvent } from "@/lib/events";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { normalizeIndianPhone } from "@/lib/auth/phone";

/**
 * Trainer logins. Supabase public sign-up is off, so the owner creates each trainer's login here:
 * email + a starting password the owner passes on. Nothing is emailed. One Supabase Auth user
 * per email, shared if the same person works at a second gym.
 */
type AdminAuth = Pick<ReturnType<typeof createSupabaseAdminClient>["auth"]["admin"], "createUser" | "updateUserById" | "getUserById">;
const admin = (): AdminAuth => createSupabaseAdminClient().auth.admin;

export const STAFF_PASSWORD_MIN = 8;

export class TrainerError extends Error {}

const rupeesToPaise = z
  .union([z.literal("").transform(() => null), z.coerce.number().min(0, "Price can't be negative").max(100000, "That price looks too high")])
  .nullable()
  .transform((v) => (v === null ? null : Math.round(v * 100)));

const profileFields = {
  name: z.string().trim().min(2, "Enter the trainer's name").max(80),
  bio: z.string().trim().max(500).transform((v) => v || null),
  specialities: z.string().max(300).transform((v) => [...new Set(v.split(",").map((s) => s.trim()).filter(Boolean))].slice(0, 10)),
  ptPrice: rupeesToPaise,
};

export const newTrainerSchema = z.object({
  ...profileFields,
  email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email")),
  password: z.string().min(STAFF_PASSWORD_MIN, `At least ${STAFF_PASSWORD_MIN} characters`).max(72),
});
export const trainerProfileSchema = z.object(profileFields);

type Ctx = { actor: Actor; db: GymDb };
export type FieldErrors = Partial<Record<string, string[]>>;
type Result<T = object> = ({ ok: true } & T) | { ok: false; errors?: FieldErrors; error?: string };

function mustManage(ctx: Ctx) {
  if (!can(ctx.actor, "staff.manage")) throw new TrainerError("Only the owner can manage trainers");
}

export async function addTrainer(ctx: Ctx, input: unknown, auth: AdminAuth = admin()): Promise<Result<{ staffId: string; reusedLogin: boolean }>> {
  mustManage(ctx);
  const parsed = newTrainerSchema.safeParse(input);
  if (!parsed.success) return { ok: false, errors: z.flattenError(parsed.error).fieldErrors };
  const { email, password, name, bio, specialities, ptPrice } = parsed.data;

  // Shared users table: bare client on purpose (users are not gym rows).
  let user = await prisma.user.findUnique({ where: { email } });
  if (user) {
    const already = await ctx.db.staff.findFirst({ where: { userId: user.id } });
    if (already) return { ok: false, errors: { email: [already.active ? "Someone with this email is already on your team" : "This trainer was removed earlier. Open them below and turn them back on."] } };
  }
  const reusedLogin = Boolean(user);
  if (!user) {
    const { data, error } = await auth.createUser({ email, password, email_confirm: true, user_metadata: { name, kind: "staff" } });
    if (error || !data.user) {
      const taken = /already|registered|exists/i.test(error?.message ?? "");
      return taken
        ? { ok: false, errors: { email: ["This email already has a Lightfoot login that isn't linked to a person here. Contact support."] } }
        : { ok: false, error: error?.message ?? "Could not create the login" };
    }
    user = await prisma.user.upsert({ where: { id: data.user.id }, create: { id: data.user.id, email, name }, update: {} });
  }
  // An existing login keeps its password: we never change a password someone else set.
  const staff = await ctx.db.staff.create({
    data: { gymId: ctx.actor.gymId, userId: user.id, role: "trainer", name, bio, specialities, ptPricePaise: ptPrice },
  });
  await recordEvent(ctx.db, ctx.actor.gymId, { type: "staff.added", subjectType: "staff", subjectId: staff.id, actorId: ctx.actor.userId, data: { role: "trainer", reusedLogin } });
  return { ok: true, staffId: staff.id, reusedLogin };
}

async function getTrainer(ctx: Ctx, staffId: string) {
  const s = await ctx.db.staff.findFirst({ where: { id: staffId, role: "trainer" } });
  if (!s) throw new TrainerError("Trainer not found");
  return s;
}

export async function updateTrainerProfile(ctx: Ctx, staffId: string, input: unknown): Promise<Result> {
  mustManage(ctx);
  await getTrainer(ctx, staffId);
  const parsed = trainerProfileSchema.safeParse(input);
  if (!parsed.success) return { ok: false, errors: z.flattenError(parsed.error).fieldErrors };
  const { name, bio, specialities, ptPrice } = parsed.data;
  await ctx.db.staff.update({ where: { id: staffId }, data: { name, bio, specialities, ptPricePaise: ptPrice } });
  await recordEvent(ctx.db, ctx.actor.gymId, { type: "staff.profile_updated", subjectType: "staff", subjectId: staffId, actorId: ctx.actor.userId });
  return { ok: true };
}

/** Does this trainer have a working sign-in? Rows added by hand or by SQL can lack one. */
export async function trainerHasLogin(userId: string, auth: AdminAuth = admin()): Promise<boolean> {
  const { data, error } = await auth.getUserById(userId);
  if (error && !/not.?found/i.test(error.message)) throw new TrainerError(error.message);
  return Boolean(data?.user);
}

/**
 * Reset a trainer's password, or give them a login if they have none yet. A new login reuses the
 * id the staff row already points at, so nothing else needs relinking.
 */
export async function resetTrainerPassword(ctx: Ctx, staffId: string, password: string, auth: AdminAuth = admin()): Promise<Result<{ created: boolean }>> {
  mustManage(ctx);
  const s = await getTrainer(ctx, staffId);
  if (password.length < STAFF_PASSWORD_MIN) return { ok: false, errors: { password: [`At least ${STAFF_PASSWORD_MIN} characters`] } };
  if (password.length > 72) return { ok: false, errors: { password: ["At most 72 characters"] } };
  if (!(await trainerHasLogin(s.userId, auth))) {
    const user = await prisma.user.findUnique({ where: { id: s.userId } });
    if (!user?.email) return { ok: false, error: "This trainer has no email on file, so a login can't be made." };
    const { error } = await auth.createUser({ id: s.userId, email: user.email, password, email_confirm: true, user_metadata: { name: s.name, kind: "staff" } });
    if (error) {
      const taken = /already|registered|exists/i.test(error.message);
      return { ok: false, error: taken ? "This email already has a different Lightfoot login. Contact support." : error.message };
    }
    await recordEvent(ctx.db, ctx.actor.gymId, { type: "staff.login_created", subjectType: "staff", subjectId: staffId, actorId: ctx.actor.userId });
    return { ok: true, created: true };
  }
  // A login shared with another gym is that person's own: only reset it if they work only here.
  const elsewhere = await prisma.staff.count({ where: { userId: s.userId, gymId: { not: ctx.actor.gymId } } });
  const asMember = await prisma.member.count({ where: { userId: s.userId } });
  if (elsewhere || asMember) return { ok: false, error: "This person also uses Lightfoot elsewhere, so they must change their own password." };
  const { error } = await auth.updateUserById(s.userId, { password });
  if (error) return { ok: false, error: error.message };
  await recordEvent(ctx.db, ctx.actor.gymId, { type: "staff.password_reset", subjectType: "staff", subjectId: staffId, actorId: ctx.actor.userId });
  return { ok: true, created: false };
}

/** Turn a trainer off (can't sign in to this gym) or back on. Their members stay assigned. */
export async function setTrainerActive(ctx: Ctx, staffId: string, active: boolean): Promise<Result<{ assignedMembers: number }>> {
  mustManage(ctx);
  const s = await getTrainer(ctx, staffId);
  if (s.active !== active) {
    await ctx.db.staff.update({ where: { id: staffId }, data: { active } });
    await recordEvent(ctx.db, ctx.actor.gymId, { type: active ? "staff.reactivated" : "staff.deactivated", subjectType: "staff", subjectId: staffId, actorId: ctx.actor.userId });
  }
  const assignedMembers = await ctx.db.member.count({ where: { trainerId: staffId, status: { notIn: ["gone", "closed"] } } });
  return { ok: true, assignedMembers };
}

export function listTrainers(ctx: Ctx) {
  return ctx.db.staff.findMany({
    where: { role: "trainer" },
    orderBy: [{ active: "desc" }, { name: "asc" }],
    select: {
      id: true, name: true, active: true, bio: true, specialities: true, ptPricePaise: true, createdAt: true,
      user: { select: { email: true } },
      _count: { select: { members: { where: { status: { notIn: ["gone", "closed"] } } } } },
    },
  });
}

/** A starting password that is easy to read out or type: no 0/O, 1/l. */
export function startingPassword(): string {
  const chars = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const buf = new Uint32Array(10);
  crypto.getRandomValues(buf);
  return Array.from(buf, (n) => chars[n % chars.length]).join("");
}

export type TrainerImportRow = { name: string; email: string; phone: string; specialities: string; ptPrice: string };
export type TrainerImportResult =
  | { ok: true; name: string; email: string; phone: string | null; password: string | null }
  | { ok: false; name: string; email: string; error: string };

/**
 * Add several trainers at once, each with their own starting password. Rows are independent:
 * one bad row doesn't stop the others. A login that already exists keeps its password (null).
 */
export async function importTrainers(ctx: Ctx, rows: TrainerImportRow[], auth: AdminAuth = admin()): Promise<TrainerImportResult[]> {
  mustManage(ctx);
  if (rows.length > 50) throw new TrainerError("Add at most 50 trainers at a time.");
  const out: TrainerImportResult[] = [];
  const seen = new Set<string>();
  for (const r of rows) {
    const email = r.email.trim().toLowerCase();
    const name = r.name.trim();
    if (seen.has(email)) { out.push({ ok: false, name, email, error: "Same email as a row above" }); continue; }
    seen.add(email);
    const password = startingPassword();
    const res = await addTrainer(ctx, { name, email, password, bio: "", specialities: r.specialities ?? "", ptPrice: r.ptPrice ?? "" }, auth);
    if (res.ok) {
      const phone = r.phone?.trim() ? normalizeIndianPhone(r.phone) : null;
      out.push({ ok: true, name, email, phone, password: res.reusedLogin ? null : password });
    } else {
      const first = res.error ?? Object.values(res.errors ?? {}).flat()[0] ?? "Couldn't add";
      out.push({ ok: false, name, email, error: first });
    }
  }
  return out;
}
