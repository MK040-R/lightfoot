/**
 * Member logins: phone number + password (decided 8 Dec 2026; one-time codes come later).
 *
 * Supabase Auth's phone provider needs an SMS provider configured, which we don't have yet,
 * so each phone maps to a fixed login address on MEMBER_LOGIN_DOMAIN and we use Supabase's
 * email + password sign-in. Nothing is ever emailed to these addresses (accounts are created
 * already confirmed by the server). When WhatsApp/SMS codes arrive, the same auth user gets
 * its phone set and signs in with a code; member rows don't change.
 */
export function normalizeIndianPhone(input: string): string | null {
  const digits = input.replace(/[^\d+]/g, "");
  let d = digits.startsWith("+") ? digits.slice(1) : digits;
  if (d.startsWith("00")) d = d.slice(2);
  if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  if (d.length === 10) d = "91" + d;
  if (!/^91[6-9]\d{9}$/.test(d)) return null; // Indian mobile numbers start 6-9
  return "+" + d;
}

export function memberLoginEmail(e164: string, domain = process.env.MEMBER_LOGIN_DOMAIN ?? "members.lightfoot.health"): string {
  return `${e164.replace(/^\+/, "")}@${domain}`;
}

export const MEMBER_PASSWORD_MIN = 6;
