import { logoBySlug } from "@/lib/brand";
import { SLUG_RE } from "@/lib/brand/host";

/** The gym's logo (public: it's on the gym's posters too). Cached hard; the ?v= in links changes with every upload. */
export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!SLUG_RE.test(slug)) return new Response("Not found", { status: 404 });
  const logo = await logoBySlug(slug);
  if (!logo) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(logo.data), {
    headers: {
      "Content-Type": logo.contentType,
      "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'",
    },
  });
}
