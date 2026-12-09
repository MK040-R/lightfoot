import { firstName } from "@/lib/members/whatsapp";
import { METHOD_LABEL } from "@/lib/payments/collect";
import { rupees } from "./money";

/** WhatsApp text confirming a payment. The trainer or owner sends it from their phone. */
export function receiptText(a: { name: string; gymName: string; amountPaise: number; method: string; duePaise: number; what?: string | null; until?: string | null }): string {
  return [
    `Hi ${firstName(a.name)}, ${a.gymName} received ${rupees(a.amountPaise)} (${METHOD_LABEL[a.method] ?? a.method})${a.what ? ` for ${a.what}` : ""}. Thank you!`,
    a.until ? `Your membership runs until ${a.until}.` : null,
    a.duePaise > 0 ? `Still due: ${rupees(a.duePaise)}.` : null,
  ].filter(Boolean).join("\n");
}
