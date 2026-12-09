import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { VoidPaymentForm } from "@/components/sales/forms";
import { requireStaff } from "@/lib/auth/context";
import { addDays, indiaDay, isDay, showDay } from "@/lib/members/dates";
import { rupees } from "@/lib/memberships/money";
import { listPayments } from "@/lib/memberships/queries";
import { METHOD_LABEL } from "@/lib/payments/collect";

export const metadata = { title: "Payments" };

const STATUS = { pending: "Waiting", void: "Undone", failed: "Not received" } as Record<string, string>;

export default async function PaymentsPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  const ctx = await requireStaff("owner");
  const sp = await searchParams;
  const today = indiaDay(new Date());
  const to = sp.to && isDay(sp.to) ? sp.to : today;
  const from = sp.from && isDay(sp.from) && sp.from <= to ? sp.from : addDays(to, -30);
  const rows = await listPayments(ctx, { from, to });
  const paid = rows.filter((r) => r.status === "paid");
  const total = paid.reduce((a, r) => a + r.amountPaise, 0);
  const csv = "data:text/csv;charset=utf-8," + encodeURIComponent(
    ["Date,Member,For,Amount (Rs),Method,Reference,Status,Recorded by",
      ...rows.map((r) => [indiaDay(r.paidAt), r.member.name, r.parts > 1 ? "Membership and PT" : r.subscription?.plan?.name ?? r.subscription?.package?.name ?? "", (r.amountPaise / 100).toFixed(2), METHOD_LABEL[r.method] ?? r.method, r.reference ?? "", r.status, r.recordedByName ?? (r.source === "member" ? "Member" : "")]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")),
    ].join("\n"),
  );

  return (
    <div className="grid gap-4">
      <form className="flex flex-wrap items-end gap-3" action="/gym/sales/payments">
        <div className="grid gap-1.5"><Label htmlFor="pf">From</Label><Input id="pf" type="date" name="from" defaultValue={from} max={today} /></div>
        <div className="grid gap-1.5"><Label htmlFor="pt">To</Label><Input id="pt" type="date" name="to" defaultValue={to} max={today} /></div>
        <Button type="submit" variant="outline">Show</Button>
        <Button asChild variant="ghost"><a href={csv} download={`payments-${from}-to-${to}.csv`}>Download CSV</a></Button>
      </form>
      <p className="text-sm text-muted-foreground">{paid.length} payments, {rupees(total)} received.</p>
      <Card className="gap-0 p-0">
        <ul className="divide-y" aria-label="Payments">
          {rows.map((r) => (
            <li key={r.id} className="flex flex-wrap items-start gap-3 px-4 py-3 text-sm">
              <span className="w-14 shrink-0 text-xs text-muted-foreground">{showDay(r.paidAt)}</span>
              <div className="min-w-40 flex-1">
                <Link href={`/gym/members/${r.member.id}`} className="font-semibold hover:underline">{r.member.name}</Link>
                <div className="text-xs text-muted-foreground">
                  {r.parts > 1 ? "Membership and PT" : r.subscription?.plan?.name ?? r.subscription?.package?.name ?? "Payment"} · {METHOD_LABEL[r.method] ?? r.method}
                  {r.reference && <> · {r.reference}</>}
                  {r.recordedByName && <> · by {r.recordedByName}</>}
                  {r.voidReason && <> · {r.voidReason}</>}
                </div>
              </div>
              {STATUS[r.status] && <Badge variant="outline">{STATUS[r.status]}</Badge>}
              <span className={`font-semibold tabular-nums ${r.status !== "paid" ? "text-muted-foreground line-through" : ""}`}>{rupees(r.amountPaise)}</span>
              {r.status === "paid" && r.provider === "manual" && (
                <details className="w-full sm:w-auto"><summary className="cursor-pointer text-xs text-muted-foreground">Undo</summary><div className="mt-2"><VoidPaymentForm paymentId={r.id} /></div></details>
              )}
            </li>
          ))}
          {rows.length === 0 && <li className="px-4 py-6 text-sm text-muted-foreground">No payments in these dates.</li>}
        </ul>
      </Card>
    </div>
  );
}
