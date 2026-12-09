/**
 * Gym brand colours. Pure functions, no server code, so the settings preview and the server
 * build exactly the same palette.
 *
 * The owner picks any colour. We keep it as picked for decoration (the member app's header band,
 * icon tiles) and derive a readable version for text and buttons: white text on it, and it as text
 * on white, both need a contrast of at least 4.5 (WCAG AA). If the picked colour is too light we
 * darken it in small steps, keeping its hue, until it passes.
 */

export const LIGHTFOOT_GREEN = "#0f4c3f";
export const MIN_CONTRAST = 4.5;

/** Colours offered as one-tap swatches. All pass AA with white text as they are. */
export const SWATCHES = [
  "#0f4c3f", "#1d4ed8", "#4338ca", "#7e22ce", "#be123c", "#c2410c", "#a16207", "#15803d", "#0e7490", "#1f2937",
] as const;

type Rgb = [number, number, number];

export function normalizeHex(input: string | null | undefined): string | null {
  if (!input) return null;
  let h = input.trim().replace(/^#/, "").toLowerCase();
  if (/^[0-9a-f]{3}$/.test(h)) h = h.split("").map((c) => c + c).join("");
  return /^[0-9a-f]{6}$/.test(h) ? `#${h}` : null;
}

function rgb(hex: string): Rgb {
  const h = normalizeHex(hex) ?? LIGHTFOOT_GREEN;
  return [0, 2, 4].map((i) => parseInt(h.slice(1 + i, 3 + i), 16)) as Rgb;
}

function toHex([r, g, b]: Rgb): string {
  return `#${[r, g, b].map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0")).join("")}`;
}

/** Mix `a` toward `b` by `t` (0 = a, 1 = b). */
export function mix(a: string, b: string, t: number): string {
  const x = rgb(a), y = rgb(b);
  return toHex([0, 1, 2].map((i) => x[i]! + (y[i]! - x[i]!) * t) as Rgb);
}

/** WCAG relative luminance, 0 (black) to 1 (white). */
export function luminance(hex: string): number {
  const [r, g, b] = rgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** The picked colour, darkened just enough for white text on it (and it as text on white). */
export function readable(hex: string): string {
  let c = normalizeHex(hex) ?? LIGHTFOOT_GREEN;
  for (let i = 0; i < 40 && contrast(c, "#ffffff") < MIN_CONTRAST; i++) c = mix(c, "#000000", 0.05);
  return c;
}

/** Text colour for content sitting on the picked colour itself. */
export function onColor(hex: string): "#ffffff" | "#111827" {
  return contrast(hex, "#ffffff") >= contrast(hex, "#111827") ? "#ffffff" : "#111827";
}

export type Palette = {
  /** As the owner picked it: header band, icon tile. */
  vivid: string;
  /** Text on the vivid colour. */
  onVivid: string;
  /** Readable version: buttons, links, active tabs. White text always passes on it. */
  brand: string;
  brandStrong: string;
  brandSoft: string;
  /** Dark, slightly tinted sidebar for staff screens. */
  sidebar: string;
  sidebarAccent: string;
  /** True when `brand` had to be darkened from what was picked. */
  adjusted: boolean;
};

export function palette(picked: string | null | undefined): Palette {
  const vivid = normalizeHex(picked) ?? LIGHTFOOT_GREEN;
  const brand = readable(vivid);
  return {
    vivid,
    onVivid: onColor(vivid),
    brand,
    brandStrong: mix(brand, "#000000", 0.22),
    brandSoft: mix(vivid, "#ffffff", 0.9),
    sidebar: mix(vivid, "#0b0e14", 0.84),
    sidebarAccent: mix(vivid, "#0b0e14", 0.68),
    adjusted: brand !== vivid,
  };
}

/** CSS variables that re-colour every screen (see globals.css). Set on <body>. */
export function paletteVars(p: Palette): Record<string, string> {
  return {
    "--color-brand": p.brand,
    "--color-brand-strong": p.brandStrong,
    "--color-brand-soft": p.brandSoft,
    "--color-brand-vivid": p.vivid,
    "--color-on-brand-vivid": p.onVivid,
    "--primary": p.brand,
    "--secondary": p.brandSoft,
    "--secondary-foreground": p.brandStrong,
    "--sidebar": p.sidebar,
    "--sidebar-accent": p.sidebarAccent,
    "--sidebar-border": p.sidebarAccent,
  };
}

/** Two letters for a gym with no logo: "Iron Republic Fitness" → "IR". */
export function monogram(name: string): string {
  const words = name.replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter(Boolean);
  const skip = new Set(["the", "fitness", "gym", "club", "studio", "and", "of"]);
  const main = words.filter((w) => !skip.has(w.toLowerCase()));
  const use = (main.length ? main : words).slice(0, 2);
  return use.map((w) => w[0]!.toUpperCase()).join("") || "G";
}
