"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { GYM_COOKIE } from "@/lib/auth/context";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { signUpGym } from "@/lib/signup/gym";

export type StartState = { errors?: Partial<Record<string, string[]>>; error?: string; values?: Record<string, string> };

const FIELDS = ["ownerName", "email", "password", "gymName", "city", "phone", "code", "website"] as const;

export async function startGymAction(_: StartState, form: FormData): Promise<StartState> {
  const input = Object.fromEntries(FIELDS.map((f) => [f, String(form.get(f) ?? "")]));
  const res = await signUpGym(input);
  const { password: _pw, website: _hp, ...keep } = input; // never send the password back to the page
  if (!res.ok) return { errors: res.errors, error: res.error, values: keep };

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword({ email: res.email, password: input.password });
  if (error) redirect("/login?as=staff");
  (await cookies()).set(GYM_COOKIE, res.gymId, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 365 });
  redirect("/gym/setup");
}
