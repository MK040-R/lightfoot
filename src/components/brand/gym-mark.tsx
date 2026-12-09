import { cn } from "@/lib/utils";
import type { Brand } from "@/lib/brand";

/** What a gym mark needs. Plain data, so client previews (Settings → Brand) can draw it too. */
export type MarkProps = {
  name: string;
  logoUrl: string | null;
  logoTone: "dark" | "light";
  monogram: string;
  vivid: string;
  onVivid: string;
};

export function markProps(b: Brand): MarkProps {
  return { name: b.shortName, logoUrl: b.logoUrl, logoTone: b.logoTone, monogram: b.monogram, vivid: b.palette.vivid, onVivid: b.palette.onVivid };
}

/**
 * The gym's logo on a tile, or its initials on its colour. A dark logo gets a white tile and a light
 * (white) logo a tile in the gym's colour, so it reads on any background.
 */
export function GymMark({ mark, size = 40, className }: { mark: MarkProps; size?: number; className?: string }) {
  const bg = mark.logoUrl ? (mark.logoTone === "dark" ? "#ffffff" : mark.vivid) : mark.vivid;
  return (
    <span
      className={cn("grid shrink-0 place-items-center overflow-hidden rounded-[22%] ring-1 ring-black/5", className)}
      style={{ width: size, height: size, background: bg }}
      aria-hidden
    >
      {mark.logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={mark.logoUrl} alt="" className="size-[82%] object-contain" />
      ) : (
        <span className="font-bold tracking-tight" style={{ color: mark.onVivid, fontSize: size * (mark.monogram.length > 1 ? 0.4 : 0.5) }}>
          {mark.monogram}
        </span>
      )}
    </span>
  );
}

/** Lightfoot's own small mark: a stride line. */
export function LightfootGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" className={cn("size-3.5", className)} aria-hidden fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <path d="M2.5 11.5c2.5 0 3.2-7 6-7s2.6 4.5 5 4.5" />
    </svg>
  );
}

/** "Powered by Lightfoot": present on every gym-branded screen, never the hero. */
export function PoweredBy({ className, onDark = false }: { className?: string; onDark?: boolean }) {
  return (
    <a
      href="https://lightfoot.health"
      target="_blank"
      rel="noopener"
      className={cn("inline-flex items-center gap-1 text-[11px] font-medium", onDark ? "text-white/55 hover:text-white/80" : "text-muted-foreground/80 hover:text-muted-foreground", className)}
    >
      Powered by <LightfootGlyph className="size-3" /> <span className="font-semibold tracking-tight">Lightfoot</span>
    </a>
  );
}

/**
 * The top of a public, gym-branded page (join, check-in, sign-in): logo and name large, in the gym's
 * colour band. Without a gym (plain lightfoot.health) it shows Lightfoot.
 */
export function GymMasthead({ brand, eyebrow }: { brand: Brand | null; eyebrow?: string }) {
  if (!brand) {
    return (
      <div className="flex items-center gap-2 px-6 pt-6 text-brand">
        <LightfootGlyph className="size-5" />
        <span className="text-xl font-bold tracking-tight">Lightfoot</span>
      </div>
    );
  }
  return (
    <div className="flex items-center gap-3 rounded-t-2xl px-6 py-5" style={{ background: brand.palette.vivid, color: brand.palette.onVivid }}>
      <GymMark mark={markProps(brand)} size={48} className="ring-white/20" />
      <div className="min-w-0">
        {eyebrow && <div className="text-xs font-semibold opacity-80">{eyebrow}</div>}
        <div className="truncate text-lg leading-tight font-bold tracking-tight">{brand.name}</div>
      </div>
    </div>
  );
}

/** Card wrapper for public pages: masthead, body, and Lightfoot underneath. */
export function BrandedCard({ brand, eyebrow, children }: { brand: Brand | null; eyebrow?: string; children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh place-items-center bg-background px-4 py-8">
      <div className="flex w-full max-w-sm flex-col items-center gap-4">
        <div className="w-full overflow-hidden rounded-2xl border bg-card shadow-xs">
          <GymMasthead brand={brand} eyebrow={eyebrow} />
          <div className="flex flex-col gap-4 p-6">{children}</div>
        </div>
        {brand && <PoweredBy />}
      </div>
    </div>
  );
}
