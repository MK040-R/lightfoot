import Link from "next/link";
import QRCode from "qrcode";
import { headers } from "next/headers";
import { requireStaff } from "@/lib/auth/context";
import { PrintButton } from "./print-button";

export const metadata = { title: "QR posters" };

async function appUrl() {
  const env = process.env.NEXT_PUBLIC_APP_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "");
  if (env) return env.replace(/\/$/, "");
  const h = await headers();
  return `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
}

function Poster({ title, line, svg, url }: { title: string; line: string; svg: string; url: string }) {
  return (
    <section className="flex break-after-page flex-col items-center gap-4 rounded-2xl border bg-white p-8 text-center text-black print:min-h-[90vh] print:justify-center print:border-0">
      <div className="text-sm font-bold tracking-tight text-brand">Lightfoot</div>
      <h2 className="text-3xl font-semibold tracking-tight">{title}</h2>
      <p className="max-w-sm text-base">{line}</p>
      <div className="w-64 max-w-full" dangerouslySetInnerHTML={{ __html: svg }} />
      <p className="text-xs break-all text-neutral-500">{url}</p>
    </section>
  );
}

/** Printable QR posters: check-in (by the entrance) and join (front desk). Owner only. */
export default async function PosterPage() {
  const ctx = await requireStaff("owner");
  const base = await appUrl();
  const checkIn = `${base}/check-in/${ctx.gym.slug}`;
  const join = `${base}/join/${ctx.gym.slug}`;
  const svg = (u: string) => QRCode.toString(u, { type: "svg", margin: 1, errorCorrectionLevel: "M" });
  const [a, b] = await Promise.all([svg(checkIn), svg(join)]);
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6 p-4 print:p-0">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Link href="/gym/members/check-ins" className="text-sm font-semibold text-accent-blue">Back to check-ins</Link>
        <p className="text-sm text-muted-foreground">Print and stick the check-in QR by the entrance, the join QR at the front desk. Each prints on its own page.</p>
        <PrintButton />
      </div>
      <Poster title={`Check in at ${ctx.gym.name}`} line="Scan with your phone camera and tap Check in. One point for every day you come in." svg={a} url={checkIn} />
      <Poster title={`Join ${ctx.gym.name}`} line="New here? Scan to sign up in a minute." svg={b} url={join} />
    </div>
  );
}
