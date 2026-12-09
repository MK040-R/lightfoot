import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Alert } from "@/components/ui/alert";
import { CheckInButton } from "@/components/attendance/check-in-button";
import { memberAtGym } from "@/lib/attendance/context";
import { CAN_CHECK_IN, memberAttendance } from "@/lib/attendance/service";
import { getUserId } from "@/lib/auth/context";
import { prisma } from "@/lib/db/client";
import { findGymBySlug } from "@/lib/join";

export const metadata: Metadata = { title: "Check in" };

/**
 * The gym's check-in QR points here (/check-in/<gym-slug>). Scanning it opens this page in the
 * phone's browser; the member taps Check in and their location is checked against the gym's pin.
 * The QR alone proves nothing (anyone can photograph it), which is why location is checked.
 */
export default async function CheckInPage({ params }: { params: Promise<{ gymSlug: string }> }) {
  const { gymSlug } = await params;
  const gym = await findGymBySlug(prisma, gymSlug);
  if (!gym) notFound();
  if (!(await getUserId())) redirect(`/login?as=member&next=/check-in/${gym.slug}`);
  const ctx = await memberAtGym(gym.id);

  let body: React.ReactNode;
  if (!ctx) {
    body = (
      <Alert variant="warn">
        You&apos;re signed in, but not as a member of {gym.name}. New here?{" "}
        <Link href={`/join/${gym.slug}`} className="font-semibold underline">Join {gym.name}</Link>
      </Alert>
    );
  } else {
    const me = await ctx.db.member.findUniqueOrThrow({ where: { id: ctx.actor.memberId }, select: { status: true } });
    const a = await memberAttendance(ctx, ctx.actor.memberId);
    const doneToday = a?.stats.lastVisit === a?.today;
    body = CAN_CHECK_IN.includes(me.status) ? (
      <>
        <CheckInButton gymSlug={gym.slug} done={doneToday} />
        {a && (
          <p className="text-sm text-muted-foreground">
            This week: <b className="text-foreground">{a.stats.thisWeek}</b> · Points: <b className="text-foreground">{a.points}</b>
            {a.stats.weekStreak > 1 && <> · {a.stats.weekStreak}-week streak</>}
          </p>
        )}
        <Link href="/me" className="text-sm font-semibold text-accent-blue">Open my app</Link>
      </>
    ) : (
      <Alert variant="warn">Your membership isn&apos;t active, so check-in is off. Talk to the front desk to renew.</Alert>
    );
  }

  return (
    <div className="grid min-h-dvh place-items-center bg-background px-4 py-8">
      <div className="flex w-full max-w-sm flex-col gap-4 rounded-2xl border bg-card p-6 shadow-xs">
        <div>
          <div className="text-sm font-bold tracking-tight text-brand">Lightfoot</div>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">Check in at {gym.name}</h1>
          {ctx && <p className="mt-1 text-sm text-muted-foreground">Hi {ctx.actor.name.split(" ")[0]}. One point for every day you come in.</p>}
        </div>
        {body}
      </div>
    </div>
  );
}
