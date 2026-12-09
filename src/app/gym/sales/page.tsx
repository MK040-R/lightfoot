import Link from "next/link";
import { MessageCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ActionButton } from "@/components/members/action-form";
import { RejectPaymentForm } from "@/components/sales/forms";
import { confirmPaymentAction } from "@/app/gym/sales/actions";
import { requireStaff } from "@/lib/auth/context";
import { dateOnly, showDate, showDay } from "@/lib/members/dates";
import { firstName, waLink } from "@/lib/members/whatsapp";
import { rupees } from "@/lib/memberships/money";
import { listPlans, salesOverview } from "@/lib/memberships/queries";
import { METHOD_LABEL } from "@/lib/payments/collect";

export const metadata = { title: "Sales" };

const d = (day: string) => showDate(dateOnly(day));

function Tile({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <Card className="gap-1">
      <div className="text-xs font-semibold text-muted-foreground">{label}</div>
      <div className="text-2xl font-semibold tabular-nums">{value}</div>
      {sub && <div className="text-xs text-muted-foreground">{sub}</div>}
    </Card>
  );
}

export default async function SalesPage() {
  const ctx = await requireStaff("owner");
  const [o, plans] = await Promise.all([salesOverview(ctx), listPlans(ctx)]);
  const monthName = new Intl.DateTimeFormat("en-IN", { month: "long", timeZone: "UTC" }).format(dateOnly(o.month.start));

  return (
    <div className="grid gap-4">
      {plans.length === 0 && (
        <Card className="border-warn/50">
          <CardTitle>Start here: add your plans and prices</CardTitle>
          <p className="text-sm text-muted-foreground">Members join on a plan you set (1 month, 3 months, a year) and can add a PT package.</p>
          <div><Button asChild><Link href="/gym/sales/plans">Add plans</Link></Button></div>
        </Card>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile label={`Collected in ${monthName}`} value={rupees(o.month.totalPaise)} sub={o.month.byMethod.map(([m, p]) => `${METHOD_LABEL[m] ?? m} ${rupees(p)}`).join(" · ") || "Nothing yet"} />
        <Tile label="Dues" value={rupees(o.duesTotal)} sub={`${o.dues.length} ${o.dues.length === 1 ? "member" : "members"}`} />
        <Tile label="Renewals due" value={String(o.renewals.filter((r) => !r.lapsed).length)} sub="Next 14 days" />
        <Tile label="UPI to check" value={String(o.pending.length)} sub="Members say they paid" />
      </div>

      {o.pending.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>UPI payments to check</CardTitle>
            <CardDescription>Members paid your UPI QR and sent the reference. Find it in your bank or UPI app, then confirm.</CardDescription>
          </CardHeader>
          <ul className="grid gap-3">
            {o.pending.map((p) => (
              <li key={p.id} className="flex flex-wrap items-start gap-3 text-sm">
                <div className="min-w-48 flex-1">
                  <Link href={`/gym/members/${p.member.id}`} className="font-semibold hover:underline">{p.member.name}</Link>
                  <div className="text-muted-foreground">{rupees(p.amountPaise)} · ref <b className="text-foreground">{p.reference}</b> · {showDay(p.createdAt)}</div>
                </div>
                <ActionButton action={confirmPaymentAction} fields={{ paymentId: p.id }} variant="secondary">Received</ActionButton>
                <details><summary className="cursor-pointer text-xs font-semibold text-muted-foreground">Not received</summary><div className="mt-2"><RejectPaymentForm paymentId={p.id} /></div></details>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="gap-3">
          <CardHeader>
            <CardTitle>Renewals due</CardTitle>
            <CardDescription>Memberships ending in the next 14 days, and ones that ended in the last 30 without a renewal.</CardDescription>
          </CardHeader>
          <ul className="divide-y">
            {o.renewals.map((r) => (
              <li key={r.subId} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                <Link href={`/gym/members/${r.member.id}`} className="min-w-0 flex-1">
                  <div className="font-semibold hover:underline">{r.member.name}</div>
                  <div className="text-xs text-muted-foreground">{r.plan} · {r.lapsed ? "ended" : "ends"} {d(r.endsOn)}</div>
                </Link>
                {r.lapsed && <Badge variant="bad">Lapsed</Badge>}
                <Button asChild variant="ghost" size="sm" aria-label={`WhatsApp ${r.member.name}`}>
                  <a href={waLink(r.member.phone, `Hi ${firstName(r.member.name)}, your ${ctx.gym.name} membership ${r.lapsed ? "ended" : "ends"} on ${d(r.endsOn)}. Shall I renew it for you?`)} target="_blank" rel="noreferrer"><MessageCircle /></a>
                </Button>
                <Button asChild variant="outline" size="sm"><Link href={`/gym/members/${r.member.id}/sell?mode=renew`}>Renew</Link></Button>
              </li>
            ))}
            {o.renewals.length === 0 && <li className="py-2 text-sm text-muted-foreground">None coming up.</li>}
          </ul>
        </Card>

        <Card className="gap-3">
          <CardHeader>
            <CardTitle>Dues</CardTitle>
            <CardDescription>Sold but not fully paid. Open a member to take the payment.</CardDescription>
          </CardHeader>
          <ul className="divide-y">
            {o.dues.map((r) => (
              <li key={r.member.id} className="flex items-center gap-2 py-2 text-sm">
                <Link href={`/gym/members/${r.member.id}`} className="min-w-0 flex-1">
                  <div className="font-semibold hover:underline">{r.member.name}</div>
                  <div className="text-xs text-muted-foreground">{r.items.join(", ")}</div>
                </Link>
                <span className="font-semibold text-bad tabular-nums">{rupees(r.duePaise)}</span>
                <Button asChild variant="ghost" size="sm" aria-label={`WhatsApp ${r.member.name}`}>
                  <a href={waLink(r.member.phone, `Hi ${firstName(r.member.name)}, a reminder from ${ctx.gym.name}: ${rupees(r.duePaise)} is due for ${r.items.join(", ")}. You can pay at the desk or by UPI in the app.`)} target="_blank" rel="noreferrer"><MessageCircle /></a>
                </Button>
              </li>
            ))}
            {o.dues.length === 0 && <li className="py-2 text-sm text-muted-foreground">No dues.</li>}
          </ul>
        </Card>
      </div>

      <Card className="gap-3">
        <CardHeader>
          <CardTitle>Payments this month</CardTitle>
          <CardDescription><Link href="/gym/sales/payments" className="font-semibold text-accent-blue">All payments</Link></CardDescription>
        </CardHeader>
        <ul className="divide-y">
          {o.recent.map((p) => (
            <li key={p.id} className="flex items-center gap-3 py-2 text-sm">
              <span className="w-14 shrink-0 text-xs text-muted-foreground">{showDay(p.paidAt)}</span>
              <Link href={`/gym/members/${p.member.id}`} className="min-w-0 flex-1 truncate hover:underline">{p.member.name}</Link>
              <span className="text-xs text-muted-foreground">{METHOD_LABEL[p.method] ?? p.method}</span>
              <span className="font-semibold tabular-nums">{rupees(p.amountPaise)}</span>
            </li>
          ))}
          {o.recent.length === 0 && <li className="py-2 text-sm text-muted-foreground">No payments yet this month.</li>}
        </ul>
      </Card>
    </div>
  );
}
