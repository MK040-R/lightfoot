import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { PageHeader } from "@/components/shell/app-shell";
import { Alert } from "@/components/ui/alert";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { MemberPaidForm } from "@/components/sales/forms";
import { UpiQr } from "@/components/sales/upi-qr";
import { requireMember } from "@/lib/auth/context";
import { showDay } from "@/lib/members/dates";
import { rupees } from "@/lib/memberships/money";
import { memberMoney, paymentAccount } from "@/lib/memberships/queries";
import { collectFor } from "@/lib/payments/collect";

export const metadata = { title: "Pay" };

export default async function PayPage() {
  const ctx = await requireMember();
  const [{ subs, summary, pending }, account] = await Promise.all([memberMoney(ctx, ctx.actor.memberId), paymentAccount(ctx)]);
  const waiting = pending.reduce((a, p) => a + p.amountPaise, 0);
  const toPay = Math.max(0, summary.duePaise - waiting);
  const collect = collectFor(account, ctx.gym.name, toPay, `${ctx.actor.name} ${ctx.gym.name}`.slice(0, 50));

  return (
    <>
      <p className="mb-3"><Link href="/me" className="inline-flex items-center gap-1 text-sm font-semibold text-accent-blue"><ChevronLeft className="size-4" /> Home</Link></p>
      <PageHeader title="Pay" sub={ctx.gym.name} />
      <div className="flex flex-col gap-3">
        {pending.length > 0 && (
          <Alert variant="good">
            {pending.map((p) => <div key={p.id}>{rupees(p.amountPaise)} sent {showDay(p.createdAt)} (ref {p.reference}): waiting for the gym to confirm.</div>)}
          </Alert>
        )}
        {summary.duePaise === 0 && <Card><p className="text-sm">Nothing to pay. You&apos;re all paid up.</p></Card>}
        {toPay > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>{rupees(toPay)} due</CardTitle>
              <CardDescription>{summary.dues.map((d) => subs.find((s) => s.id === d.sub.id)?.name).filter(Boolean).join(", ")}</CardDescription>
            </CardHeader>
            {collect.kind === "upi_qr" ? (
              <>
                <UpiQr uri={collect.upiUri} caption={`Pay ${rupees(toPay)} to ${collect.payee} (${collect.upiId}) from any UPI app.`} />
                <p className="text-sm">After paying, enter the reference from your UPI app so the gym can match it.</p>
                <MemberPaidForm duePaise={toPay} />
              </>
            ) : (
              <p className="text-sm text-muted-foreground">Pay at the gym desk by cash, card or UPI. The gym will mark it paid.</p>
            )}
          </Card>
        )}
      </div>
    </>
  );
}
