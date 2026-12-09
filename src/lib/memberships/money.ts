/** Money is stored in paise as whole numbers (design rule 10) and shown in rupees, Indian style. */

const inr = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2, minimumFractionDigits: 0 });

/** 150000 → "₹1,500"; 150050 → "₹1,500.50". */
export function rupees(paise: number): string {
  const sign = paise < 0 ? "-" : "";
  const abs = Math.abs(paise);
  const whole = abs % 100 === 0;
  return `${sign}₹${whole ? inr.format(abs / 100) : (abs / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** "1,500", "₹ 1500.50", "1500" → paise. Empty or invalid → null. At most 2 decimals, never negative. */
export function parseRupees(input: string | null | undefined): number | null {
  const s = String(input ?? "").replace(/[₹,\s]/g, "").replace(/^rs\.?/i, "");
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const [r, p = ""] = s.split(".");
  const paise = Number(r) * 100 + Number(p.padEnd(2, "0"));
  return Number.isSafeInteger(paise) && paise <= 100_000_000_00 ? paise : null; // up to ₹10 crore
}

/** The amount as UPI wants it: "1500.00". */
export function upiAmount(paise: number): string {
  return (paise / 100).toFixed(2);
}
