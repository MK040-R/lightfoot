import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { prisma } from "@/lib/db/client";
import { getContext } from "@/lib/auth/context";
import { GYM_HEADER } from "./headers";
import { monogram, palette, type Palette } from "./color";

/**
 * The gym brand a screen wears. Members should feel it's their gym's app; Lightfoot stays in the
 * footer ("Powered by Lightfoot").
 *
 * Which gym: the gym's own sub-domain or public link (set by src/proxy.ts), else the signed-in
 * person's gym, else none (plain Lightfoot, e.g. lightfoot.health/login).
 *
 * Reads with the bare client on purpose: brand is public (it's on the gym's posters), and on public
 * pages there is no signed-in gym to fence to. Only brand fields are read.
 */
export type Brand = {
  gymId: string;
  slug: string;
  /** Full name, e.g. "Iron Republic Fitness". */
  name: string;
  /** What goes on the app and the home-screen icon, e.g. "Iron Republic". Falls back to name. */
  shortName: string;
  color: string | null;
  palette: Palette;
  logoUrl: string | null;
  /** "dark" logos need a light tile behind them, "light" logos a dark one. */
  logoTone: "dark" | "light";
  monogram: string;
  /** Home-screen and browser icon in the gym's brand. */
  iconUrl: (variant: "192" | "512" | "maskable" | "apple" | "favicon") => string;
};

const SELECT = {
  id: true, slug: true, name: true, displayName: true, brandColor: true, logoTone: true, logoVersion: true,
  logo: { select: { gymId: true } },
} as const;

type Row = { id: string; slug: string; name: string; displayName: string | null; brandColor: string | null; logoTone: string | null; logoVersion: number; logo: { gymId: string } | null };

export function toBrand(g: Row): Brand {
  const shortName = g.displayName?.trim() || g.name;
  return {
    gymId: g.id,
    slug: g.slug,
    name: g.name,
    shortName,
    color: g.brandColor,
    palette: palette(g.brandColor),
    logoUrl: g.logo ? `/brand/${g.slug}/logo?v=${g.logoVersion}` : null,
    logoTone: g.logoTone === "light" ? "light" : "dark",
    monogram: monogram(shortName),
    iconUrl: (variant) => `/brand/${g.slug}/icon/${variant}?v=${g.logoVersion}-${(g.brandColor ?? "").replace("#", "")}`,
  };
}

export const brandBySlug = cache(async (slug: string): Promise<Brand | null> => {
  const g = await prisma.gym.findUnique({ where: { slug }, select: SELECT });
  return g ? toBrand(g) : null;
});

export const brandById = cache(async (id: string): Promise<Brand | null> => {
  const g = await prisma.gym.findUnique({ where: { id }, select: SELECT });
  return g ? toBrand(g) : null;
});

/** The brand for this request, or null for plain Lightfoot. */
export const currentBrand = cache(async (): Promise<Brand | null> => {
  const slug = (await headers()).get(GYM_HEADER);
  if (slug) {
    const b = await brandBySlug(slug);
    if (b) return b;
  }
  const ctx = await getContext().catch(() => null);
  return ctx ? brandById(ctx.gym.id) : null;
});

/** The logo bytes for the public logo and icon routes. */
export async function logoBySlug(slug: string) {
  const g = await prisma.gym.findUnique({ where: { slug }, select: { logo: { select: { data: true, contentType: true, width: true, height: true } } } });
  return g?.logo ?? null;
}
