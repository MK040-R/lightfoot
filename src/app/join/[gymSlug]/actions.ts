"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db/client";
import { GYM_COOKIE, getUserId } from "@/lib/auth/context";
import { memberLoginEmail } from "@/lib/auth/phone";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { findGymBySlug, joinWithLogin, selfSignUp } from "@/lib/join";

export type JoinState = { error?: string; reason?: "invalid" | "has_login" | "ask_trainer" };

async function rememberGym(gymId: string) {
  (await cookies()).set(GYM_COOKIE, gymId, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 365 });
}

export async function signUpAction(slug: string, _: JoinState, form: FormData): Promise<JoinState> {
  const gym = await findGymBySlug(prisma, slug);
  if (!gym) return { error: "This gym link isn't working. Ask the gym for a new one.", reason: "invalid" };
  const password = String(form.get("password") ?? "");
  const outcome = await selfSignUp(prisma, gym, { name: form.get("name"), phone: form.get("phone"), password });
  if (!outcome.ok) return { error: outcome.message, reason: outcome.reason };

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword({ email: memberLoginEmail(outcome.phone), password });
  if (error) redirect("/login?as=member");
  await rememberGym(gym.id);
  redirect("/welcome");
}

export async function joinSignedInAction(slug: string): Promise<JoinState> {
  const gym = await findGymBySlug(prisma, slug);
  const userId = await getUserId();
  if (!gym || !userId) redirect(`/join/${slug}`);
  const outcome = await joinWithLogin(prisma, gym, userId);
  if (!outcome.ok) return { error: outcome.message, reason: outcome.reason };
  await rememberGym(gym.id);
  redirect("/welcome");
}
