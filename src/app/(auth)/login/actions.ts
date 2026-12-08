"use server";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { memberLoginEmail, normalizeIndianPhone } from "@/lib/auth/phone";
import { GYM_COOKIE } from "@/lib/auth/context";
import { safeJoinPath } from "@/lib/join/next";

export type LoginState = { error?: string };

const staffSchema = z.object({ email: z.email(), password: z.string().min(1) });
const memberSchema = z.object({ phone: z.string().min(1), password: z.string().min(1) });

const WRONG = "That didn't match. Check the details and try again.";

export async function signInStaff(_: LoginState, form: FormData): Promise<LoginState> {
  const parsed = staffSchema.safeParse({ email: form.get("email"), password: form.get("password") });
  if (!parsed.success) return { error: "Enter your email and password." };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { error: WRONG };
  redirect("/");
}

export async function signInMember(_: LoginState, form: FormData): Promise<LoginState> {
  const parsed = memberSchema.safeParse({ phone: form.get("phone"), password: form.get("password") });
  if (!parsed.success) return { error: "Enter your phone number and password." };
  const phone = normalizeIndianPhone(parsed.data.phone);
  if (!phone) return { error: "Enter a 10-digit Indian mobile number." };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword({ email: memberLoginEmail(phone), password: parsed.data.password });
  if (error) return { error: WRONG + " Forgot it? Ask your trainer to reset it." };
  redirect(safeJoinPath(form.get("next")) ?? "/me"); // back to a gym's join link, if they came from one
}

export async function signOut() {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  (await cookies()).delete(GYM_COOKIE);
  redirect("/login");
}
