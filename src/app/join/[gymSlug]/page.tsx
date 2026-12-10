import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db/client";
import { getUserId } from "@/lib/auth/context";
import { findGymBySlug, isMemberOf } from "@/lib/join";
import { JoinForm, JoinSignedIn } from "./join-form";
import { brandBySlug } from "@/lib/brand";
import { BrandedCard } from "@/components/brand/gym-mark";
import { WhatsappUs } from "@/components/member/whatsapp-us";

export const metadata: Metadata = { title: "Join" };

/** Self sign-up from the gym's QR code or link. Public: no sign-in needed to open it. */
export default async function JoinPage({ params }: { params: Promise<{ gymSlug: string }> }) {
  const { gymSlug } = await params;
  const gym = await findGymBySlug(prisma, gymSlug);
  if (!gym) notFound();

  const userId = await getUserId();
  const already = userId ? await isMemberOf(prisma, gym.id, userId) : false;
  const brand = await brandBySlug(gym.slug);

  return (
    <BrandedCard brand={brand} eyebrow="Welcome to">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Join {brand?.shortName ?? gym.name}</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Set up your account in a minute. Then a few questions about you, so your trainer can plan your first session.
        </p>
      </div>
      {already ? (
        <Link href="/me" className="font-semibold text-brand underline">You&apos;re already a member here. Open the app</Link>
      ) : userId ? (
        <JoinSignedIn slug={gym.slug} gymName={gym.name} />
      ) : (
        <JoinForm slug={gym.slug} />
      )}
      {!already && (
        <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          Questions before you join? <WhatsappUs number={gym.whatsappNumber ?? null} gymName={gym.name} text={`Hi, I have a question about joining ${gym.name}.`} />
        </p>
      )}
    </BrandedCard>
  );
}
