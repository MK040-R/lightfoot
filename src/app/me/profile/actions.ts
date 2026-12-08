"use server";
import { z } from "zod";
import { requireMember } from "@/lib/auth/context";
import { MEMBER_PASSWORD_MIN, memberLoginEmail } from "@/lib/auth/phone";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { recordEvent } from "@/lib/events";

export type PasswordState = { error?: string; done?: boolean };

const schema = z.object({
  current: z.string().min(1, "Enter your current password"),
  next: z.string().min(MEMBER_PASSWORD_MIN, `Use at least ${MEMBER_PASSWORD_MIN} characters`).max(72),
});

export async function changePassword(_: PasswordState, form: FormData): Promise<PasswordState> {
  const ctx = await requireMember();
  const parsed = schema.safeParse({ current: form.get("current"), next: form.get("next") });
  if (!parsed.success) return { error: parsed.error.issues[0]!.message };
  const me = await ctx.db.member.findUniqueOrThrow({ where: { id: ctx.actor.memberId }, select: { phone: true } });

  const supabase = await createSupabaseServerClient();
  const check = await supabase.auth.signInWithPassword({ email: memberLoginEmail(me.phone), password: parsed.data.current });
  if (check.error) return { error: "Your current password didn't match." };
  const { error } = await supabase.auth.updateUser({ password: parsed.data.next });
  if (error) return { error: "We couldn't change it. Try again." };

  await recordEvent(ctx.db, ctx.actor.gymId, { type: "member.password_changed", subjectType: "member", subjectId: ctx.actor.memberId, actorId: ctx.actor.userId });
  return { done: true };
}
