import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getContext } from "@/lib/auth/context";
import { homeFor } from "@/lib/auth/resolve";
import { BrandedCard } from "@/components/brand/gym-mark";
import { StartForm } from "./start-form";

export const metadata: Metadata = { title: "Set up your gym" };

/** Public: a gym owner signs up here and lands in the setup guide. */
export default async function StartPage() {
  const ctx = await getContext();
  if (ctx) redirect(homeFor(ctx.actor));
  return (
    <BrandedCard brand={null}>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Set up your gym</h1>
        <p className="mt-2 text-sm text-muted-foreground">Two minutes. Then a short guide walks you through prices, trainers and members.</p>
      </div>
      <StartForm needsCode={Boolean(process.env.SIGNUP_CODE?.trim())} />
      <p className="text-center text-sm text-muted-foreground">
        Already have an account? <Link href="/login?as=staff" className="font-semibold text-brand">Sign in</Link>
      </p>
    </BrandedCard>
  );
}
