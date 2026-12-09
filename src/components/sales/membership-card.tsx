import Link from "next/link";
import { Snowflake } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ActionButton } from "@/components/members/action-form";
import { can, type Actor } from "@/lib/access";
import type { GymDb } from "@/lib/db/scoped";
import { dateOnly, dayOf, showDate, showDay } from "@/lib/members/dates";
import { rupees } from "@/lib/memberships/money";
import { memberMoney } from "@/lib/memberships/queries";
import { METHOD_LABEL } from "@/lib/payments/collect";
import { confirmPaymentAction, ptSessionAction, unfreezeAction } from "@/app/gym/sales/actions";
import { CancelSubscriptionForm, FreezeForm, RecordPaymentForm, RejectPaymentForm, VoidPaymentForm } from "./forms";

const STATE_LABEL = { upcoming: "Starts later", active: "Active", frozen: "Frozen", ended: "Ended", cancelled: "Cancelled" } as const;
const STATE_VARIANT = { upcoming: "outline", active: "good", frozen: "default", ended: "outline", cancelled: "outline" } as const;
const d = (day: string) => showDate(dateOnly(day));

/** Membership, PT sessions, dues and payments on a member's profile (staff side). */
export async function MembershipCard({ ctx, member }: { ctx: { actor: Extract<Actor, { kind: "staff" }>; db: GymDb }; member: { id: string; status: string } }) {
  const { today, subs, history: payments, summary, pending } = await memberMoney(ctx, member.id);
  const owner = ctx.actor.role === "owner";
  const canSell = can(ctx.actor, "sales.sell");
  const isLead = member.status === "enquiry" || member.status === "trial";
  const live = subs.filter((s) => s.state !== "cancelled" && s.state !== "ended");
  const past = subs.filter((s) => s.state === "cancelled" || s.state === "ended");

  if (member.status === "closed") return null;

  if (isLead && !subs.length) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Join</CardTitle>
          <CardDescription>Ready to sign up? Pick a membership, a PT package or both, and take the payment now or later.</CardDescription>
        </CardHeader>
        {canSell && <div><Button asChild><Link href={`/gym/members/${member.id}/sell`}>Join and pay</Link></Button></div>}
      </Card>
    );
  }

  return (
    <Card className="lg:col-span-2">
      <CardHeader>
        <CardTitle>Membership and payments</CardTitle>
        <CardDescription>
          {summary.membership
            ? summary.membershipState === "frozen"
              ? `Frozen until ${showDate(summary.membership.frozenUntil!)}. Covered until ${d(summary.coveredUntil!)}.`
              : `Covered until ${d(summary.coveredUntil!)} (${summary.daysLeft} ${summary.daysLeft === 1 ? "day" : "days"} left).`
            : summary.nextMembership
              ? `Membership starts ${showDate(summary.nextMembership.startsOn)}.`
              : "No current membership."}
          {summary.duePaise > 0 && <> <b className="text-bad">{rupees(summary.duePaise)} due.</b></>}
        </CardDescription>
      </CardHeader>

      {canSell && (
        <div className="flex flex-wrap gap-2">
          <Button asChild size="sm"><Link href={`/gym/members/${member.id}/sell?mode=renew`}>{summary.membership || summary.nextMembership ? "Renew" : "Sell a membership"}</Link></Button>
          <Button asChild size="sm" variant="outline"><Link href={`/gym/members/${member.id}/sell?mode=pt`}>Add PT package</Link></Button>
        </div>
      )}

      {pending.length > 0 && (
        <div className="grid gap-2 rounded-xl border border-warn/40 bg-warn/5 p-3">
          <div className="text-sm font-semibold">Waiting for your check</div>
          {pending.map((p) => (
            <div key={p.id} className="flex flex-wrap items-start gap-3 text-sm">
              <div className="min-w-40 flex-1">{rupees(p.amountPaise)} by UPI, ref <b>{p.reference}</b>, sent {showDay(p.createdAt)}. Check it arrived in your account.</div>
              <ActionButton action={confirmPaymentAction} fields={{ paymentId: p.id }} variant="secondary">Received</ActionButton>
              <details><summary className="cursor-pointer text-xs font-semibold text-muted-foreground">Not received</summary><div className="mt-2"><RejectPaymentForm paymentId={p.id} /></div></details>
            </div>
          ))}
        </div>
      )}

      <ul className="grid gap-3" aria-label="Memberships and packages">
        {live.map((s) => (
          <li key={s.id} className="grid gap-2 rounded-xl border p-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold">{s.name}</span>
              <Badge variant={STATE_VARIANT[s.state]}>{STATE_LABEL[s.state]}</Badge>
              {s.duePaise > 0 && <Badge variant="bad">{rupees(s.duePaise)} due</Badge>}
            </div>
            <div className="text-sm text-muted-foreground">
              {showDate(s.startsOn)} to {showDate(s.endsOn)}
              {s.kind === "pt" && s.trainer && <> · with {s.trainer.name}</>}
              {s.pricePaise > 0 && <> · {rupees(s.pricePaise)}</>}
              {s.frozenDays > 0 && <> · {s.frozenDays} freeze {s.frozenDays === 1 ? "day" : "days"} used</>}
              {s.frozenFrom && s.frozenUntil && s.state !== "frozen" && dayOf(s.frozenFrom) > today && <> · freeze booked {showDate(s.frozenFrom)} to {showDate(s.frozenUntil)}</>}
            </div>
            {s.kind === "pt" && s.sessionsTotal != null && (
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span><b>{s.sessionsUsed}</b> of {s.sessionsTotal} sessions used</span>
                {can(ctx.actor, "pt.markSession") && s.state === "active" && s.sessionsUsed < s.sessionsTotal && (
                  <ActionButton action={ptSessionAction} fields={{ subscriptionId: s.id, delta: "1" }} variant="ghost">Unbooked session done</ActionButton>
                )}
                {can(ctx.actor, "pt.markSession") && s.sessionsUsed > 0 && (
                  <ActionButton action={ptSessionAction} fields={{ subscriptionId: s.id, delta: "-1" }} variant="ghost">Undo</ActionButton>
                )}
              </div>
            )}
            {owner && s.kind === "membership" && (
              <div className="flex flex-wrap gap-2">
                {s.frozenUntil && dayOf(s.frozenUntil) >= today ? (
                  <ActionButton action={unfreezeAction} fields={{ subscriptionId: s.id }}><Snowflake /> Unfreeze</ActionButton>
                ) : (
                  s.plan?.maxFreezeDays !== 0 && (
                    <details>
                      <summary className="cursor-pointer text-sm font-semibold text-accent-blue"><Snowflake className="inline size-4" /> Freeze</summary>
                      <div className="mt-2">
                        <FreezeForm
                          subscriptionId={s.id}
                          today={today}
                          allowance={s.plan?.maxFreezeDays != null ? `This plan allows ${s.plan.maxFreezeDays} days; ${Math.max(0, s.plan.maxFreezeDays - s.frozenDays)} left.` : "This plan has no freeze limit."}
                        />
                      </div>
                    </details>
                  )
                )}
              </div>
            )}
            {owner && (
              <details>
                <summary className="cursor-pointer text-xs font-semibold text-muted-foreground">Sold by mistake?</summary>
                <div className="mt-2"><CancelSubscriptionForm subscriptionId={s.id} /></div>
              </details>
            )}
          </li>
        ))}
        {live.length === 0 && <li className="text-sm text-muted-foreground">Nothing running now.</li>}
      </ul>

      {canSell && summary.duePaise > 0 && (
        <div className="grid gap-2">
          <div className="text-sm font-semibold">Take a payment</div>
          <RecordPaymentForm memberId={member.id} duePaise={summary.duePaise} today={today} />
        </div>
      )}

      {(payments.length > 0 || past.length > 0) && (
        <details>
          <summary className="cursor-pointer text-sm font-semibold text-muted-foreground">History ({payments.length} {payments.length === 1 ? "payment" : "payments"}, {past.length} past)</summary>
          <ul className="mt-2 grid gap-1.5 text-sm">
            {payments.map((p) => (
              <li key={p.id} className="flex flex-wrap items-start gap-2">
                <span className="w-16 shrink-0 text-xs text-muted-foreground tabular-nums">{showDay(p.paidAt)}</span>
                <span className={p.status === "void" || p.status === "failed" ? "line-through text-muted-foreground" : ""}>
                  {rupees(p.amountPaise)} · {METHOD_LABEL[p.method] ?? p.method}{p.reference ? ` · ${p.reference}` : ""}
                </span>
                {p.status !== "paid" && <Badge variant="outline">{p.status === "pending" ? "Waiting" : p.status === "void" ? "Undone" : "Not received"}</Badge>}
                {owner && p.status === "paid" && p.provider === "manual" && (
                  <details className="ml-auto"><summary className="cursor-pointer text-xs text-muted-foreground">Undo</summary><div className="mt-2"><VoidPaymentForm paymentId={p.id} /></div></details>
                )}
              </li>
            ))}
            {past.map((s) => (
              <li key={s.id} className="flex gap-2 text-muted-foreground">
                <span className="w-16 shrink-0 text-xs tabular-nums">{showDate(s.startsOn)}</span>
                <span>{s.name}, {showDate(s.startsOn)} to {showDate(s.endsOn)} · {STATE_LABEL[s.state]}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </Card>
  );
}
