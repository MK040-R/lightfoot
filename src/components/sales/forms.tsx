"use client";
import { MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ActionForm } from "@/components/members/action-form";
import { Field, Input, Select } from "@/components/members/fields";
import {
  cancelSubscriptionAction, freezeAction, memberPaidAction, recordPaymentAction, rejectPaymentAction, savePackageAction,
  savePaymentAccountAction, savePlanAction, voidPaymentAction,
} from "@/app/gym/sales/actions";
import { METHODS } from "@/lib/payments/collect";

export function ReceiptButton({ link }: { link?: string }) {
  if (!link) return null;
  return (
    <Button asChild variant="outline" size="sm" className="self-start">
      <a href={link} target="_blank" rel="noreferrer"><MessageCircle /> Send receipt on WhatsApp</a>
    </Button>
  );
}

const Hidden = ({ name, value }: { name: string; value: string }) => <input type="hidden" name={name} value={value} />;

type PlanRow = { id: string; name: string; durationDays: number; pricePaise: number; description: string | null; maxFreezeDays: number | null };
type PackageRow = { id: string; name: string; sessions: number; validDays: number; pricePaise: number; description: string | null };

const rs = (paise: number | undefined) => (paise == null ? "" : String(paise / 100));

export function PlanForm({ plan }: { plan?: PlanRow }) {
  const k = plan?.id ?? "new";
  return (
    <ActionForm action={savePlanAction} submit={plan ? "Save plan" : "Add plan"} resetOnOk={!plan} variant={plan ? "outline" : "default"} size="sm">
      {plan && <Hidden name="id" value={plan.id} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Name" htmlFor={`pl-name-${k}`}><Input id={`pl-name-${k}`} name="name" defaultValue={plan?.name} placeholder="3 months" required /></Field>
        <Field label="Price (₹)" htmlFor={`pl-price-${k}`}><Input id={`pl-price-${k}`} name="price" inputMode="decimal" defaultValue={rs(plan?.pricePaise)} placeholder="4500" required /></Field>
        <Field label="Length (days)" htmlFor={`pl-days-${k}`} hint="30 = 1 month, 90 = 3 months, 365 = 1 year">
          <Input id={`pl-days-${k}`} name="durationDays" inputMode="numeric" defaultValue={plan?.durationDays ?? ""} placeholder="90" required />
        </Field>
        <Field label="Freeze days allowed" htmlFor={`pl-freeze-${k}`} hint="Blank = no limit. 0 = no freezing.">
          <Input id={`pl-freeze-${k}`} name="maxFreezeDays" inputMode="numeric" defaultValue={plan?.maxFreezeDays ?? ""} placeholder="15" />
        </Field>
      </div>
      <Field label="What's included (optional)" htmlFor={`pl-desc-${k}`}><Input id={`pl-desc-${k}`} name="description" defaultValue={plan?.description ?? ""} placeholder="Gym floor and cardio, all hours" /></Field>
    </ActionForm>
  );
}

export function PackageForm({ pack }: { pack?: PackageRow }) {
  const k = pack?.id ?? "new";
  return (
    <ActionForm action={savePackageAction} submit={pack ? "Save package" : "Add package"} resetOnOk={!pack} variant={pack ? "outline" : "default"} size="sm">
      {pack && <Hidden name="id" value={pack.id} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Name" htmlFor={`pk-name-${k}`}><Input id={`pk-name-${k}`} name="name" defaultValue={pack?.name} placeholder="12 sessions" required /></Field>
        <Field label="Price (₹)" htmlFor={`pk-price-${k}`}><Input id={`pk-price-${k}`} name="price" inputMode="decimal" defaultValue={rs(pack?.pricePaise)} placeholder="12000" required /></Field>
        <Field label="Sessions" htmlFor={`pk-sess-${k}`}><Input id={`pk-sess-${k}`} name="sessions" inputMode="numeric" defaultValue={pack?.sessions ?? ""} placeholder="12" required /></Field>
        <Field label="Use within (days)" htmlFor={`pk-days-${k}`}><Input id={`pk-days-${k}`} name="validDays" inputMode="numeric" defaultValue={pack?.validDays ?? ""} placeholder="45" required /></Field>
      </div>
      <Field label="Notes (optional)" htmlFor={`pk-desc-${k}`}><Input id={`pk-desc-${k}`} name="description" defaultValue={pack?.description ?? ""} placeholder="One-on-one, 60 minutes" /></Field>
    </ActionForm>
  );
}

export function UpiForm({ upiId, upiName, gymName }: { upiId: string | null; upiName: string | null; gymName: string }) {
  return (
    <ActionForm action={savePaymentAccountAction} submit="Save" size="sm">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Your gym's UPI ID" htmlFor="upi-id" hint="From your bank or UPI app, e.g. ironrepublic@okhdfcbank. Leave blank to turn the QR off.">
          <Input id="upi-id" name="upiId" defaultValue={upiId ?? ""} placeholder="name@bank" autoCapitalize="none" autoCorrect="off" spellCheck={false} />
        </Field>
        <Field label="Name shown when paying" htmlFor="upi-name" hint="Usually your business name as the bank has it.">
          <Input id="upi-name" name="upiName" defaultValue={upiName ?? ""} placeholder={gymName} />
        </Field>
      </div>
    </ActionForm>
  );
}

export function MethodSelect({ id, defaultValue = "cash", onChange }: { id: string; defaultValue?: string; onChange?: (method: string) => void }) {
  return (
    <Select id={id} name="method" defaultValue={defaultValue} onChange={onChange ? (e) => onChange(e.target.value) : undefined}>
      {METHODS.map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}
    </Select>
  );
}

export function RecordPaymentForm({ memberId, duePaise, today }: { memberId: string; duePaise: number; today: string }) {
  return (
    <ActionForm
      action={recordPaymentAction}
      submit="Record payment"
      pending="Recording…"
      resetOnOk
      size="sm"
      after={(s) => <ReceiptButton link={s.ok ? s.shareLink : undefined} />}
    >
      <Hidden name="memberId" value={memberId} />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Field label="Amount (₹)" htmlFor={`rp-amt-${memberId}`}><Input id={`rp-amt-${memberId}`} name="amount" inputMode="decimal" defaultValue={rs(duePaise)} required /></Field>
        <Field label="How" htmlFor={`rp-method-${memberId}`}><MethodSelect id={`rp-method-${memberId}`} /></Field>
        <Field label="Reference" htmlFor={`rp-ref-${memberId}`}><Input id={`rp-ref-${memberId}`} name="reference" placeholder="UPI ref (optional)" /></Field>
        <Field label="Paid on" htmlFor={`rp-day-${memberId}`}><Input id={`rp-day-${memberId}`} name="paidOn" type="date" defaultValue={today} max={today} /></Field>
      </div>
    </ActionForm>
  );
}

export function FreezeForm({ subscriptionId, today, allowance }: { subscriptionId: string; today: string; allowance: string }) {
  return (
    <ActionForm action={freezeAction} submit="Freeze" pending="Freezing…" variant="outline" size="sm">
      <Hidden name="subscriptionId" value={subscriptionId} />
      <p className="text-xs text-muted-foreground">The end date moves later by the frozen days. {allowance}</p>
      <div className="grid grid-cols-2 gap-3">
        <Field label="From" htmlFor={`fz-from-${subscriptionId}`}><Input id={`fz-from-${subscriptionId}`} name="from" type="date" defaultValue={today} min={today} required /></Field>
        <Field label="To (last frozen day)" htmlFor={`fz-to-${subscriptionId}`}><Input id={`fz-to-${subscriptionId}`} name="until" type="date" min={today} required /></Field>
      </div>
      <Field label="Why (optional)" htmlFor={`fz-why-${subscriptionId}`}><Input id={`fz-why-${subscriptionId}`} name="reason" placeholder="Travel, injury…" /></Field>
    </ActionForm>
  );
}

export function CancelSubscriptionForm({ subscriptionId }: { subscriptionId: string }) {
  return (
    <ActionForm action={cancelSubscriptionAction} submit="Cancel it" pending="Cancelling…" variant="destructive" size="sm">
      <Hidden name="subscriptionId" value={subscriptionId} />
      <Field label="Why?" htmlFor={`cs-why-${subscriptionId}`}><Input id={`cs-why-${subscriptionId}`} name="reason" placeholder="Sold by mistake" required /></Field>
    </ActionForm>
  );
}

export function VoidPaymentForm({ paymentId }: { paymentId: string }) {
  return (
    <ActionForm action={voidPaymentAction} submit="Undo payment" pending="…" variant="destructive" size="sm">
      <Hidden name="paymentId" value={paymentId} />
      <Field label="Why?" htmlFor={`vp-why-${paymentId}`}><Input id={`vp-why-${paymentId}`} name="reason" placeholder="Entered twice" required /></Field>
    </ActionForm>
  );
}

export function RejectPaymentForm({ paymentId }: { paymentId: string }) {
  return (
    <ActionForm action={rejectPaymentAction} submit="Not received" pending="…" variant="outline" size="sm">
      <Hidden name="paymentId" value={paymentId} />
      <Field label="Note (optional)" htmlFor={`rj-why-${paymentId}`}><Input id={`rj-why-${paymentId}`} name="reason" placeholder="Not in the account" /></Field>
    </ActionForm>
  );
}

export function MemberPaidForm({ duePaise }: { duePaise: number }) {
  return (
    <ActionForm action={memberPaidAction} submit="I've paid" pending="Sending…" resetOnOk>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Amount paid (₹)" htmlFor="mp-amt"><Input id="mp-amt" name="amount" inputMode="decimal" defaultValue={rs(duePaise)} required /></Field>
        <Field label="UPI reference (UTR)" htmlFor="mp-ref" hint="12 digits, in your payment app's receipt"><Input id="mp-ref" name="reference" inputMode="numeric" required /></Field>
      </div>
    </ActionForm>
  );
}
