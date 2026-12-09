import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { UpiForm } from "@/components/sales/forms";
import { UpiQr } from "@/components/sales/upi-qr";
import { requireStaff } from "@/lib/auth/context";
import { paymentAccount } from "@/lib/memberships/queries";
import { collectFor } from "@/lib/payments/collect";

export const metadata = { title: "Collecting money" };

export default async function CollectPage() {
  const ctx = await requireStaff("owner");
  const account = await paymentAccount(ctx);
  const sample = collectFor(account, ctx.gym.name, 100, "Test payment");
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Your UPI ID</CardTitle>
          <CardDescription>
            Money goes straight to your bank; Lightfoot never touches it. When a member owes money, their app shows your UPI QR with the
            amount filled in. They pay in any UPI app and send you the reference, and you confirm it once you see it in your account.
            Staff can also show the QR on the join screen.
          </CardDescription>
        </CardHeader>
        <UpiForm upiId={account?.upiId ?? null} upiName={account?.upiName ?? null} gymName={ctx.gym.name} />
        <p className="text-xs text-muted-foreground">
          A business (merchant) UPI ID from your bank or a UPI business app works best: personal UPI IDs can hit daily limits or get flagged when many people pay them.
        </p>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Check it</CardTitle>
          <CardDescription>Scan this with your own phone: it should open your UPI app with ₹1 to your business name. You don&apos;t have to pay it.</CardDescription>
        </CardHeader>
        {sample.kind === "upi_qr" ? <UpiQr uri={sample.upiUri} caption={`₹1 to ${sample.payee} (${sample.upiId})`} /> : <p className="text-sm text-muted-foreground">Add your UPI ID to see the QR.</p>}
      </Card>
      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle>Online payments (later)</CardTitle>
          <CardDescription>
            Next step: members pay by card, UPI or netbanking inside the app, the payment is confirmed on its own, and the money settles
            to your bank in a couple of days. That needs a payment account set up for your gym with our payment partner (your PAN, bank
            account and business details). We&apos;ll set it up with you on a call when it&apos;s ready; nothing here changes for your staff.
          </CardDescription>
        </CardHeader>
      </Card>
    </div>
  );
}
