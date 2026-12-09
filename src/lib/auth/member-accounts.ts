import "server-only";
import { can, memberScope, type Actor } from "@/lib/access";
import type { GymDb } from "@/lib/db/scoped";
import { prisma } from "@/lib/db/client";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { recordEvent } from "@/lib/events";
import { MEMBER_PASSWORD_MIN, memberLoginEmail } from "./phone";

type AdminAuth = Pick<ReturnType<typeof createSupabaseAdminClient>["auth"]["admin"], "createUser" | "updateUserById" | "getUserById">;

export class MemberAccountError extends Error {}

/**
 * Give a member a login, or reset their password. Used by:
 *  - self sign-up (wave 1): the member sets their own password, actor = that new member's gym context
 *  - trainer/owner reset from the member profile: "Forgot password? Ask your trainer."
 * One Supabase Auth user per phone number, shared if the person joins a second gym.
 */
export async function setMemberPassword(
  ctx: { actor: Actor; db: GymDb },
  memberId: string,
  password: string,
  admin: AdminAuth = createSupabaseAdminClient().auth.admin,
) {
  if (password.length < MEMBER_PASSWORD_MIN) throw new MemberAccountError(`Password must be at least ${MEMBER_PASSWORD_MIN} characters`);
  if (ctx.actor.kind === "staff" && !can(ctx.actor, "member.resetPassword")) throw new MemberAccountError("Not allowed");

  const member = await ctx.db.member.findFirst({ where: { AND: [{ id: memberId }, memberScope(ctx.actor)] } });
  if (!member) throw new MemberAccountError("Member not found");

  let userId = member.userId;
  if (!userId) {
    const existing = await prisma.user.findUnique({ where: { phone: member.phone } });
    userId = existing?.id ?? null;
  }
  // A users row can exist with no Supabase login behind it (rows seeded by SQL): make the login
  // under the same id so every link to it keeps working.
  let loginExists = false;
  if (userId) {
    const { data, error } = await admin.getUserById(userId);
    if (error && !/not.?found/i.test(error.message)) throw new MemberAccountError(error.message);
    loginExists = Boolean(data?.user);
  }
  if (userId && loginExists) {
    const { error } = await admin.updateUserById(userId, { password });
    if (error) throw new MemberAccountError(error.message);
  } else if (userId) {
    const { error } = await admin.createUser({
      id: userId,
      email: memberLoginEmail(member.phone),
      password,
      email_confirm: true,
      user_metadata: { phone: member.phone, kind: "member" },
    });
    if (error) throw new MemberAccountError(error.message);
  } else {
    const { data, error } = await admin.createUser({
      email: memberLoginEmail(member.phone),
      password,
      email_confirm: true, // nothing is ever sent to this address
      user_metadata: { phone: member.phone, kind: "member" },
    });
    if (error || !data.user) throw new MemberAccountError(error?.message ?? "Could not create login");
    userId = data.user.id;
    await prisma.user.upsert({
      where: { id: userId },
      create: { id: userId, phone: member.phone, name: member.name },
      update: {},
    });
  }
  if (member.userId !== userId) await ctx.db.member.update({ where: { id: member.id }, data: { userId } });
  await recordEvent(ctx.db, ctx.actor.gymId, {
    type: member.userId && loginExists ? "member.password_reset" : "member.login_created",
    subjectType: "member",
    subjectId: member.id,
    actorId: ctx.actor.userId || null, // empty during self sign-up: the login doesn't exist yet
  });
  return { userId };
}
