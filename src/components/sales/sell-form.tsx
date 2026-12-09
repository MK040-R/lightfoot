"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { ActionForm } from "@/components/members/action-form";
import { Field, Input, Select } from "@/components/members/fields";
import { sellAction } from "@/app/gym/sales/actions";
import { parseRupees, rupees } from "@/lib/memberships/money";
import { upiUri } from "@/lib/payments/collect";
import { MethodSelect, ReceiptButton } from "./forms";
import { UpiQr } from "./upi-qr";

type Plan = { id: string; name: string; durationDays: number; pricePaise: number; description: string | null };
type Pack = { id: string; name: string; sessions: number; validDays: number; pricePaise: number; description: string | null };

const rs = (p: number) => String(p / 100);
const showDay = (day: string) => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(day + "T00:00:00Z"));
const addDays = (day: string, n: number) => new Date(Date.parse(day + "T00:00:00Z") + n * 86_400_000).toISOString().slice(0, 10);

/**
 * Join and pay (also renew, add PT). Owner or trainer picks what the member buys, can change the
 * price (a discount), and records what is paid now: all, part, or nothing (it shows as dues).
 * With a UPI ID set, the member scans the gym's QR with the amount filled in.
 */
export function SellForm(props: {
  memberId: string;
  memberName: string;
  mode: "join" | "renew" | "pt";
  plans: Plan[];
  packages: Pack[];
  trainers: { id: string; name: string }[];
  defaultTrainerId: string | null;
  startsOn: string;
  today: string;
  upi: { upiId: string; payee: string } | null;
}) {
  const { mode, plans, packages } = props;
  const [planId, setPlanId] = useState(mode === "pt" ? "" : plans[0]?.id ?? "");
  const [packageId, setPackageId] = useState(mode === "pt" ? packages[0]?.id ?? "" : "");
  const plan = plans.find((p) => p.id === planId);
  const pack = packages.find((p) => p.id === packageId);
  const [planPrice, setPlanPrice] = useState(plan ? rs(plan.pricePaise) : "");
  const [packPrice, setPackPrice] = useState(pack ? rs(pack.pricePaise) : "");
  const [startsOn, setStartsOn] = useState(props.startsOn);
  const [paid, setPaid] = useState<string | null>(null); // null = follow the total
  const [method, setMethod] = useState("cash");

  const total = (plan ? parseRupees(planPrice) ?? 0 : 0) + (pack ? parseRupees(packPrice) ?? 0 : 0);
  const paidNow = paid == null ? total : parseRupees(paid) ?? 0;
  const due = Math.max(0, total - paidNow);
  const qr = useMemo(
    () => (props.upi && paidNow > 0 ? upiUri({ upiId: props.upi.upiId, payee: props.upi.payee, amountPaise: paidNow, note: `${props.memberName} ${plan?.name ?? pack?.name ?? ""}`.trim() }) : null),
    [props.upi, paidNow, props.memberName, plan?.name, pack?.name],
  );

  if (!plans.length && !packages.length) {
    return <p className="text-sm text-muted-foreground">No plans or PT packages are on sale yet. The owner adds them in Sales, Plans and prices.</p>;
  }

  return (
    <ActionForm
      action={sellAction}
      submit={mode === "join" ? "Join" : mode === "renew" ? "Renew" : "Add PT package"}
      pending="Saving…"
      size="lg"
      after={(s) => s.ok ? (
        <div className="flex flex-wrap gap-2">
          <ReceiptButton link={s.shareLink} />
          <Button asChild variant="secondary" size="sm"><Link href={`/gym/members/${props.memberId}`}>Back to {props.memberName}</Link></Button>
        </div>
      ) : null}
    >
      <input type="hidden" name="memberId" value={props.memberId} />

      <fieldset className="grid gap-3 rounded-xl border p-3">
        <legend className="px-1 text-sm font-semibold">Membership</legend>
        <Field label="Plan" htmlFor="sell-plan">
          <Select id="sell-plan" name="planId" value={planId} onChange={(e) => { setPlanId(e.target.value); const p = plans.find((x) => x.id === e.target.value); setPlanPrice(p ? rs(p.pricePaise) : ""); }}>
            <option value="">{mode === "pt" ? "No membership now" : "No membership, PT only"}</option>
            {plans.map((p) => <option key={p.id} value={p.id}>{p.name} · {rupees(p.pricePaise)}</option>)}
          </Select>
        </Field>
        {plan && (
          <div className="grid grid-cols-2 gap-3">
            <Field label="Starts" htmlFor="sell-start" hint={/^\d{4}-\d{2}-\d{2}$/.test(startsOn) ? `Ends ${showDay(addDays(startsOn, plan.durationDays - 1))}` : undefined}>
              <Input id="sell-start" name="startsOn" type="date" value={startsOn} onChange={(e) => setStartsOn(e.target.value)} required />
            </Field>
            <Field label="Price (₹)" htmlFor="sell-plan-price" hint={parseRupees(planPrice) != null && parseRupees(planPrice)! < plan.pricePaise ? `${rupees(plan.pricePaise - parseRupees(planPrice)!)} off` : "Change it to give a discount"}>
              <Input id="sell-plan-price" name="planPrice" inputMode="decimal" value={planPrice} onChange={(e) => setPlanPrice(e.target.value)} />
            </Field>
          </div>
        )}
      </fieldset>

      <fieldset className="grid gap-3 rounded-xl border p-3">
        <legend className="px-1 text-sm font-semibold">Personal training</legend>
        {packages.length ? (
          <>
            <Field label="PT package" htmlFor="sell-pack">
              <Select id="sell-pack" name="packageId" value={packageId} onChange={(e) => { setPackageId(e.target.value); const p = packages.find((x) => x.id === e.target.value); setPackPrice(p ? rs(p.pricePaise) : ""); }}>
                <option value="">No PT</option>
                {packages.map((p) => <option key={p.id} value={p.id}>{p.name}{p.name.includes(String(p.sessions)) ? "" : ` · ${p.sessions} sessions`} · {rupees(p.pricePaise)}</option>)}
              </Select>
            </Field>
            {pack && (
              <div className="grid grid-cols-2 gap-3">
                <Field label="Trainer" htmlFor="sell-trainer">
                  <Select id="sell-trainer" name="ptTrainerId" defaultValue={props.defaultTrainerId ?? ""} required>
                    <option value="" disabled>Pick a trainer</option>
                    {props.trainers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </Select>
                </Field>
                <Field label="Price (₹)" htmlFor="sell-pack-price" hint={`Use within ${pack.validDays} days`}>
                  <Input id="sell-pack-price" name="packagePrice" inputMode="decimal" value={packPrice} onChange={(e) => setPackPrice(e.target.value)} />
                </Field>
              </div>
            )}
          </>
        ) : <p className="text-sm text-muted-foreground">No PT packages on sale yet.</p>}
      </fieldset>

      <fieldset className="grid gap-3 rounded-xl border p-3">
        <legend className="px-1 text-sm font-semibold">Payment</legend>
        <p className="text-sm">Total <b>{rupees(total)}</b>{due > 0 && <> · <span className="text-bad">{rupees(due)} will show as due</span></>}</p>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Paid now (₹)" htmlFor="sell-paid" hint="Part or nothing is fine; the rest is due.">
            <Input id="sell-paid" name="paidNow" inputMode="decimal" value={paid ?? rs(total)} onChange={(e) => setPaid(e.target.value)} />
          </Field>
          <Field label="How" htmlFor="sell-method">
            <MethodSelect id="sell-method" onChange={setMethod} />
          </Field>
        </div>
        <Field label="Reference (optional)" htmlFor="sell-ref"><Input id="sell-ref" name="reference" placeholder="UPI ref, card slip number" /></Field>
        {method === "upi" && qr && (
          <UpiQr uri={qr} caption={`Ask ${props.memberName.split(" ")[0]} to scan: ${rupees(paidNow)} to ${props.upi!.payee}. Check it arrived before you save.`} showAppButton={false} />
        )}
        {method === "upi" && !props.upi && <p className="text-xs text-muted-foreground">Add your gym&apos;s UPI ID in Sales, Collecting money, to show a QR here.</p>}
        <Field label="Note (optional)" htmlFor="sell-note"><Input id="sell-note" name="note" placeholder="New Year offer" /></Field>
      </fieldset>
    </ActionForm>
  );
}
