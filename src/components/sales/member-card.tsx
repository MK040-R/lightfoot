import Link from "next/link";
import { CreditCard } from "lucide-react";
import { Card } from "@/components/ui/card";
import type { Actor } from "@/lib/access";
import type { GymDb } from "@/lib/db/scoped";
import { dateOnly, showDate } from "@/lib/members/dates";
import { rupees } from "@/lib/memberships/money";
import { memberMoney } from "@/lib/memberships/queries";

/** Member home: their membership, PT sessions left, and dues with a Pay link. */
export async function MyMembershipCard({ ctx }: { ctx: { actor: Extract<Actor, { kind: "member" }>; db: GymDb } }) {
  const { summary, subs } = await memberMoney(ctx, ctx.actor.memberId);
  if (!subs.length) return null;
  const m = summary.membership;
  return (
    <Card className="gap-1">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-semibold"><CreditCard className="size-5 text-brand" aria-hidden /> Membership</div>
        {summary.duePaise > 0 && <Link href="/me/pay" className="text-sm font-semibold text-accent-blue">Pay {rupees(summary.duePaise)}</Link>}
      </div>
      <p className="text-sm">
        {m
          ? summary.membershipState === "frozen"
            ? `On hold until ${showDate(m.frozenUntil!)}. Runs until ${showDate(dateOnly(summary.coveredUntil!))}.`
            : `Runs until ${showDate(dateOnly(summary.coveredUntil!))} (${summary.daysLeft} ${summary.daysLeft === 1 ? "day" : "days"} left).`
          : summary.nextMembership
            ? `Starts ${showDate(summary.nextMembership.startsOn)}.`
            : "Your membership has ended. Ask at the desk to renew."}
      </p>
      {summary.pt && summary.ptSessionsLeft != null && (
        <p className="text-sm text-muted-foreground">PT: {summary.ptSessionsLeft} of {summary.pt.sessionsTotal} sessions left, use by {showDate(summary.pt.endsOn)}.</p>
      )}
    </Card>
  );
}
