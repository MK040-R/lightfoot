import "server-only";
import { z } from "zod";
import type { PrismaClient } from "@/generated/prisma/client";
import { prisma as defaultPrisma } from "@/lib/db/client";
import { forGym } from "@/lib/db/scoped";
import { recordEvent } from "@/lib/events";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { normalizeIndianPhone } from "@/lib/auth/phone";
import { RESERVED_SUBDOMAINS, SLUG_RE } from "@/lib/brand/host";
import { STAFF_PASSWORD_MIN } from "@/lib/gym-setup/trainers";

/**
 * A gym owner signs up on their own: one form makes their login, the gym and their owner role,
 * then the setup guide takes over. Supabase public sign-up stays off; we create the login with the
 * admin API (email confirmed), the same way the owner creates trainer logins.
 *
 * Guard rails: a hidden honeypot field, and SIGNUP_CODE. When SIGNUP_CODE is set, the form asks for
 * it and refuses without it (use that while sign-up is invite-only). No email check and no rate
 * limit yet: see the PR notes.
 */
type AdminAuth = Pick<ReturnType<typeof createSupabaseAdminClient>["auth"]["admin"], "createUser" | "deleteUser">;

export const gymSignupSchema = z.object({
  ownerName: z.string().trim().min(2, "Enter your name").max(80, "That name is too long"),
  email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email")),
  password: z.string().min(STAFF_PASSWORD_MIN, `Use at least ${STAFF_PASSWORD_MIN} characters`).max(72),
  gymName: z.string().trim().min(2, "Enter your gym's name").max(80, "Keep the name under 80 characters"),
  city: z.string().trim().min(2, "Enter your area and city").max(120),
  phone: z.string().trim().min(1, "Enter your mobile number"),
  code: z.string().trim().optional(),
  website: z.string().optional(), // honeypot: people never see it, bots fill it in
});

export type SignupResult =
  | { ok: true; gymId: string; slug: string; email: string }
  | { ok: false; errors?: Partial<Record<string, string[]>>; error?: string };

/** "Iron Republic Gym, Baner!" → "iron-republic-gym-baner". Never a reserved name. */
export function slugify(name: string): string {
  let s = name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "");
  if (!s) s = "gym";
  if (RESERVED_SUBDOMAINS.has(s)) s = `${s}-gym`;
  return SLUG_RE.test(s) ? s : "gym";
}

/** The first free slug: base, base-2, base-3 ... */
export async function freeSlug(db: Pick<PrismaClient, "gym">, name: string): Promise<string> {
  const base = slugify(name);
  const taken = new Set((await db.gym.findMany({ where: { slug: { startsWith: base } }, select: { slug: true } })).map((g) => g.slug));
  if (!taken.has(base)) return base;
  for (let i = 2; ; i++) if (!taken.has(`${base}-${i}`)) return `${base}-${i}`;
}

export async function signUpGym(
  input: unknown,
  deps: { auth?: AdminAuth; prisma?: PrismaClient; code?: string | null } = {},
): Promise<SignupResult> {
  const prisma = deps.prisma ?? defaultPrisma;
  const requiredCode = deps.code !== undefined ? deps.code : process.env.SIGNUP_CODE?.trim() || null;
  const parsed = gymSignupSchema.safeParse(input);
  if (!parsed.success) return { ok: false, errors: z.flattenError(parsed.error).fieldErrors };
  const d = parsed.data;
  if (d.website) return { ok: false, error: "Something went wrong. Please try again." };
  if (requiredCode && d.code !== requiredCode) return { ok: false, errors: { code: ["That code isn't right. Ask us for one on WhatsApp."] } };
  const phone = normalizeIndianPhone(d.phone);
  if (!phone) return { ok: false, errors: { phone: ["Enter a 10-digit Indian mobile number"] } };

  if (await prisma.user.findUnique({ where: { email: d.email }, select: { id: true } })) {
    return { ok: false, errors: { email: ["This email already has a Lightfoot login. Sign in instead, or use another email."] } };
  }

  const auth = deps.auth ?? createSupabaseAdminClient().auth.admin;
  const { data, error } = await auth.createUser({ email: d.email, password: d.password, email_confirm: true, user_metadata: { name: d.ownerName, kind: "staff" } });
  if (error || !data.user) {
    const taken = /already|registered|exists/i.test(error?.message ?? "");
    return taken
      ? { ok: false, errors: { email: ["This email already has a Lightfoot login. Sign in instead, or use another email."] } }
      : { ok: false, error: "We couldn't create your login. Please try again in a minute." };
  }
  const userId = data.user.id;

  try {
    // Two people could pick the same name at the same moment; a clash on slug just retries.
    for (let attempt = 0; ; attempt++) {
      const slug = await freeSlug(prisma, d.gymName);
      try {
        const gym = await prisma.$transaction(async (tx) => {
          await tx.user.create({ data: { id: userId, email: d.email, name: d.ownerName } });
          const gym = await tx.gym.create({ data: { name: d.gymName, slug, address: d.city, phone } });
          await tx.staff.create({ data: { gymId: gym.id, userId, role: "owner", name: d.ownerName } });
          return gym;
        });
        await recordEvent(forGym(prisma, gym.id), gym.id, { type: "gym.signed_up", subjectType: "gym", subjectId: gym.id, actorId: userId, data: { slug } });
        return { ok: true, gymId: gym.id, slug, email: d.email };
      } catch (e) {
        if (attempt < 3 && (e as { code?: string }).code === "P2002") continue;
        throw e;
      }
    }
  } catch (e) {
    await auth.deleteUser(userId).catch(() => undefined); // don't leave a login with no gym
    console.error("gym sign-up failed", e);
    return { ok: false, error: "We couldn't set up your gym. Please try again in a minute." };
  }
}
