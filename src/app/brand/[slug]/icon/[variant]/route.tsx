import { ImageResponse } from "next/og";
import { brandBySlug, logoBySlug } from "@/lib/brand";
import { SLUG_RE } from "@/lib/brand/host";

/**
 * Home-screen and browser icons in the gym's brand: the logo on a tile, or the gym's initials on its
 * colour. "maskable" keeps everything inside the centre safe zone (Android crops it to a circle).
 */
const VARIANTS = {
  "192": { size: 192, pad: 0.12, radius: 0.22 },
  "512": { size: 512, pad: 0.12, radius: 0.22 },
  maskable: { size: 512, pad: 0.2, radius: 0 },
  apple: { size: 180, pad: 0.12, radius: 0 },
  favicon: { size: 32, pad: 0.08, radius: 0.2 },
} as const;

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string; variant: string }> }) {
  const { slug, variant } = await params;
  const v = VARIANTS[variant as keyof typeof VARIANTS];
  if (!v || !SLUG_RE.test(slug)) return new Response("Not found", { status: 404 });
  const brand = await brandBySlug(slug);
  if (!brand) return new Response("Not found", { status: 404 });
  const logo = brand.logoUrl ? await logoBySlug(slug) : null;

  const p = brand.palette;
  // A dark logo sits on white; a light logo (or the initials) sits on the gym's colour.
  const bg = logo ? (brand.logoTone === "dark" ? "#ffffff" : p.vivid) : p.vivid;
  const inner = Math.round(v.size * (1 - v.pad * 2));
  let content: React.ReactElement;
  if (logo) {
    const src = `data:${logo.contentType};base64,${Buffer.from(logo.data).toString("base64")}`;
    const scale = Math.min(inner / logo.width, inner / logo.height);
    // eslint-disable-next-line @next/next/no-img-element
    content = <img src={src} width={Math.round(logo.width * scale)} height={Math.round(logo.height * scale)} alt="" />;
  } else {
    content = (
      <div style={{ color: p.onVivid, fontSize: Math.round(inner * (brand.monogram.length > 1 ? 0.5 : 0.62)), fontWeight: 700, letterSpacing: -1 }}>
        {brand.monogram}
      </div>
    );
  }
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: bg, borderRadius: Math.round(v.size * v.radius) }}>
        {content}
      </div>
    ),
    { width: v.size, height: v.size, headers: { "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800" } },
  );
}
