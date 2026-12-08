import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Results messages are signed: header `x-lightfoot-signature: t=<unix seconds>,v1=<hex hmac>`,
 * HMAC-SHA256 over `${t}.${rawBody}` with the gym's engine secret. Messages older than
 * the tolerance are refused (replay protection); saving the same session twice is a no-op.
 */
export const SIGNATURE_HEADER = "x-lightfoot-signature";
const TOLERANCE_S = 300;

export function signPayload(rawBody: string, secret: string, now = Math.floor(Date.now() / 1000)): string {
  const mac = createHmac("sha256", secret).update(`${now}.${rawBody}`).digest("hex");
  return `t=${now},v1=${mac}`;
}

export function verifySignature(rawBody: string, header: string | null, secret: string, now = Math.floor(Date.now() / 1000)): boolean {
  if (!header) return false;
  const parts = Object.fromEntries(header.split(",").map((p) => p.trim().split("=", 2) as [string, string]));
  const t = Number(parts.t);
  if (!Number.isInteger(t) || !parts.v1 || Math.abs(now - t) > TOLERANCE_S) return false;
  const expected = Buffer.from(createHmac("sha256", secret).update(`${t}.${rawBody}`).digest("hex"), "hex");
  const got = Buffer.from(parts.v1, "hex");
  return got.length === expected.length && timingSafeEqual(got, expected);
}
