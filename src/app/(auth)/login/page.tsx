import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getContext, getUserId } from "@/lib/auth/context";
import { homeFor } from "@/lib/auth/resolve";
import { brandBySlug, currentBrand } from "@/lib/brand";
import { slugFromPath } from "@/lib/brand/host";
import { BrandedCard } from "@/components/brand/gym-mark";
import { Alert } from "@/components/ui/alert";
import { LoginForms } from "./login-forms";
import { safeJoinPath } from "@/lib/join/next";

export const metadata: Metadata = { title: "Sign in" };

/**
 * Sign in. On a gym's sub-domain (or when coming from a gym's join or check-in link) the page wears
 * that gym's brand and offers to join it.
 */
export default async function LoginPage({ searchParams }: { searchParams: Promise<{ as?: string; next?: string }> }) {
  const { as, next } = await searchParams;
  const joinPath = safeJoinPath(next);
  const ctx = await getContext();
  if (ctx) redirect(joinPath ?? homeFor(ctx.actor));
  const fromLink = joinPath ? slugFromPath(joinPath) : null;
  const brand = (fromLink ? await brandBySlug(fromLink) : null) ?? (await currentBrand());
  const signedInElsewhere = Boolean(brand && (await getUserId()));

  return (
    <BrandedCard brand={brand} eyebrow={brand ? "Sign in to" : undefined}>
      <h1 className="text-2xl font-semibold tracking-tight">Sign in</h1>
      {signedInElsewhere && brand && (
        <Alert variant="warn">You&apos;re signed in, but not at {brand.shortName}. Sign in with your {brand.shortName} account, or join below.</Alert>
      )}
      <LoginForms initial={as === "staff" ? "staff" : "member"} next={joinPath ?? undefined} />
      {brand ? (
        <p className="text-center text-sm text-muted-foreground">
          New to {brand.shortName}? <Link href={`/join/${brand.slug}`} className="font-semibold text-brand">Join here</Link>
        </p>
      ) : (
        <p className="text-center text-sm text-muted-foreground">
          Own a gym? <Link href="/start" className="font-semibold text-brand">Set up your gym</Link>
        </p>
      )}
    </BrandedCard>
  );
}
