import Link from "next/link";
import QRCode from "qrcode";
import { headers } from "next/headers";
import { requireStaff } from "@/lib/auth/context";
import { brandById, type Brand } from "@/lib/brand";
import { gymLink } from "@/lib/brand/host";
import { GymMark, PoweredBy, markProps } from "@/components/brand/gym-mark";
import { PrintButton } from "./print-button";

export const metadata = { title: "QR posters" };

async function appUrl() {
  const env = process.env.NEXT_PUBLIC_APP_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "");
  if (env) return env.replace(/\/$/, "");
  const h = await headers();
  return `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
}

function Poster({ brand, title, line, svg, url }: { brand: Brand; title: string; line: string; svg: string; url: string }) {
  return (
    <section className="flex break-after-page flex-col items-center overflow-hidden rounded-2xl border bg-white text-center text-black print:min-h-[90vh] print:border-0 [print-color-adjust:exact]">
      <div className="flex w-full items-center justify-center gap-3 px-8 py-6" style={{ background: brand.palette.vivid, color: brand.palette.onVivid }}>
        <GymMark mark={markProps(brand)} size={56} className="ring-white/25" />
        <div className="text-2xl font-bold tracking-tight">{brand.name}</div>
      </div>
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-8">
        <h2 className="text-3xl font-semibold tracking-tight">{title}</h2>
        <p className="max-w-sm text-base">{line}</p>
        <div className="w-64 max-w-full" dangerouslySetInnerHTML={{ __html: svg }} />
        <p className="text-sm font-semibold break-all" style={{ color: brand.palette.brand }}>{url.replace(/^https?:\/\//, "")}</p>
        <PoweredBy className="mt-2" />
      </div>
    </section>
  );
}

/** Printable QR posters in the gym's brand: check-in (by the entrance) and join (front desk). Owner only. */
export default async function PosterPage() {
  const ctx = await requireStaff("owner");
  const base = await appUrl();
  const brand = (await brandById(ctx.gym.id))!;
  const checkIn = gymLink(ctx.gym.slug, "check-in", base);
  const join = gymLink(ctx.gym.slug, "join", base);
  const svg = (u: string) => QRCode.toString(u, { type: "svg", margin: 1, errorCorrectionLevel: "M" });
  const [a, b] = await Promise.all([svg(checkIn), svg(join)]);
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6 p-4 print:p-0">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Link href="/gym/members/check-ins" className="text-sm font-semibold text-accent-blue">Back to check-ins</Link>
        <p className="text-sm text-muted-foreground">Print and stick the check-in QR by the entrance, the join QR at the front desk. Each prints on its own page.</p>
        <PrintButton />
      </div>
      <Poster brand={brand} title="Check in here" line="Scan with your phone camera and tap Check in. One point for every day you come in." svg={a} url={checkIn} />
      <Poster brand={brand} title={`Join ${brand.shortName}`} line="New here? Scan to sign up in a minute." svg={b} url={join} />
    </div>
  );
}
