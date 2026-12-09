import { upiAmount } from "@/lib/memberships/money";

/**
 * How a member pays a due amount. Screens ask `collectFor()` and render whatever comes back, so
 * adding an online provider (Razorpay Route, wave 4) changes this file and a webhook, not the UI.
 *
 *   upi_qr:   the gym's own UPI ID as a QR (and a tap-to-pay link on phones). The member pays in
 *             any UPI app; staff confirm it, or the member sends the reference for staff to confirm.
 *   checkout: a provider-hosted payment page. The provider's webhook marks the payment paid.
 *   none:     the gym hasn't set anything up; staff record cash/card by hand.
 */
export type Collect =
  | { kind: "upi_qr"; upiUri: string; upiId: string; payee: string; amountPaise: number; note: string }
  | { kind: "checkout"; url: string; amountPaise: number }
  | { kind: "none" };

export type PaymentAccountRow = { upiId: string | null; upiName: string | null; provider: string; providerAccount: string | null; providerStatus: string | null } | null;

/** A UPI ID: name@bank, the format every UPI app accepts. */
export const UPI_ID = /^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z][a-zA-Z0-9.\-]{1,64}$/;

/** NPCI "upi://pay" link. Amount fixed, so the member can't change it in their app. */
export function upiUri(a: { upiId: string; payee: string; amountPaise: number; note: string }): string {
  const q = new URLSearchParams({ pa: a.upiId, pn: a.payee, am: upiAmount(a.amountPaise), cu: "INR", tn: a.note.slice(0, 50) });
  return `upi://pay?${q.toString().replace(/\+/g, "%20")}`;
}

export function collectFor(account: PaymentAccountRow, gymName: string, amountPaise: number, note: string): Collect {
  if (!account || amountPaise <= 0) return { kind: "none" };
  // Wave 4: if (account.provider === "razorpay" && account.providerStatus === "activated") return { kind: "checkout", ... }
  if (account.upiId && UPI_ID.test(account.upiId)) {
    const payee = account.upiName?.trim() || gymName;
    return { kind: "upi_qr", upiId: account.upiId, payee, amountPaise, note, upiUri: upiUri({ upiId: account.upiId, payee, amountPaise, note }) };
  }
  return { kind: "none" };
}

export const METHODS = [
  { key: "cash", label: "Cash" },
  { key: "upi", label: "UPI" },
  { key: "card", label: "Card" },
  { key: "bank", label: "Bank transfer" },
] as const;
export type Method = (typeof METHODS)[number]["key"];
export const METHOD_LABEL: Record<string, string> = { ...Object.fromEntries(METHODS.map((m) => [m.key, m.label])), link: "Online" };
