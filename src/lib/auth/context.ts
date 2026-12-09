import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { forbidden, redirect } from "next/navigation";
import { prisma } from "@/lib/db/client";
import { forGym, type GymDb } from "@/lib/db/scoped";
import type { Actor } from "@/lib/access";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { supabaseConfigured } from "@/lib/supabase/env";
import { HOST_GYM_HEADER } from "@/lib/brand/headers";
import { listActors, pickActor } from "./resolve";

export const GYM_COOKIE = "lf_gym";

export type Ctx<A extends Actor = Actor> = {
  actor: A;
  gym: { id: string; name: string; slug: string };
  db: GymDb;
};

/** The signed-in Supabase user id, or null. Verified (JWT signature checked) by getClaims. */
export const getUserId = cache(async (): Promise<string | null> => {
  await cookies(); // always per-request: auth pages must never be prerendered
  if (!supabaseConfigured()) return null;
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getClaims();
  return (data?.claims?.sub as string | undefined) ?? null;
});

const loadContext = cache(async (want: "staff" | "member" | "any"): Promise<Ctx | null> => {
  const userId = await getUserId();
  if (!userId) return null;
  let actors = await listActors(prisma, userId);
  let preferred = (await cookies()).get(GYM_COOKIE)?.value;
  // On a gym's own sub-domain (iron-republic.lightfoot.health) only roles at that gym count.
  const hostSlug = (await headers()).get(HOST_GYM_HEADER);
  if (hostSlug) {
    const hostGym = await prisma.gym.findUnique({ where: { slug: hostSlug }, select: { id: true } });
    actors = actors.filter((a) => a.gymId === hostGym?.id);
    preferred = hostGym?.id;
  }
  const actor = pickActor(actors, want, preferred);
  if (!actor) return null;
  const gym = await prisma.gym.findUniqueOrThrow({ where: { id: actor.gymId }, select: { id: true, name: true, slug: true } });
  return { actor, gym, db: forGym(prisma, actor.gymId) };
});

/** Any signed-in gym role, or null. */
export const getContext = () => loadContext("any");

/** Staff pages. Not signed in → /login. Signed in without a staff role → 403. */
export async function requireStaff(...roles: ("owner" | "trainer")[]): Promise<Ctx<Extract<Actor, { kind: "staff" }>>> {
  const userId = await getUserId();
  if (!userId) redirect("/login");
  const ctx = await loadContext("staff");
  if (!ctx || ctx.actor.kind !== "staff") forbidden();
  if (roles.length && !roles.includes(ctx.actor.role)) forbidden();
  return ctx as Ctx<Extract<Actor, { kind: "staff" }>>;
}

/** Member pages. Not signed in → /login?as=member. Signed in without a member record → 403. */
export async function requireMember(): Promise<Ctx<Extract<Actor, { kind: "member" }>>> {
  const userId = await getUserId();
  if (!userId) redirect("/login?as=member");
  const ctx = await loadContext("member");
  if (!ctx || ctx.actor.kind !== "member") forbidden();
  return ctx as Ctx<Extract<Actor, { kind: "member" }>>;
}
