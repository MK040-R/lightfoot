import { describe, expect, it } from "vitest";
import { MIN_CONTRAST, SWATCHES, contrast, monogram, normalizeHex, onColor, palette, readable } from "@/lib/brand/color";
import { gymLink, rewriteForGym, slugFromHost, slugFromPath } from "@/lib/brand/host";
import { pngSize } from "@/lib/gym-setup/brand";

describe("brand colours", () => {
  it("reads hex colours, short and long, and rejects anything else", () => {
    expect(normalizeHex("#C2410C")).toBe("#c2410c");
    expect(normalizeHex("f80")).toBe("#ff8800");
    expect(normalizeHex("orange")).toBeNull();
    expect(normalizeHex("#12345")).toBeNull();
  });

  it("keeps a colour that already reads well", () => {
    expect(readable("#0f4c3f")).toBe("#0f4c3f");
    expect(palette("#c2410c").adjusted).toBe(false);
  });

  it("darkens a light colour until white text on it passes AA", () => {
    for (const c of ["#ffd400", "#ffffff", "#7dd3fc", "#f97316"]) {
      const p = palette(c);
      expect(p.adjusted).toBe(true);
      expect(contrast(p.brand, "#ffffff")).toBeGreaterThanOrEqual(MIN_CONTRAST);
      expect(p.vivid).toBe(c); // the header band keeps the colour as picked
    }
  });

  it("puts dark text on a light vivid colour and white on a dark one", () => {
    expect(onColor("#ffd400")).toBe("#111827");
    expect(onColor("#1f2937")).toBe("#ffffff");
    expect(contrast(palette("#ffd400").vivid, palette("#ffd400").onVivid)).toBeGreaterThanOrEqual(MIN_CONTRAST);
  });

  it("offers only swatches that pass as they are", () => {
    for (const c of SWATCHES) expect(palette(c).adjusted).toBe(false);
  });

  it("falls back to Lightfoot green with no colour", () => {
    expect(palette(null).brand).toBe("#0f4c3f");
  });

  it("makes initials from the gym name, skipping filler words", () => {
    expect(monogram("Iron Republic Fitness")).toBe("IR");
    expect(monogram("The Gym")).toBe("TG");
    expect(monogram("Anytime")).toBe("A");
  });
});

describe("gym web addresses", () => {
  const root = "lightfoot.health";
  it("finds the gym from its sub-domain", () => {
    expect(slugFromHost("iron-republic.lightfoot.health", root)).toBe("iron-republic");
    expect(slugFromHost("Iron-Republic.lightfoot.health:443", root)).toBe("iron-republic");
    expect(slugFromHost("iron-republic.localhost:3000", "")).toBe("iron-republic");
  });

  it("ignores our own hosts and anything else", () => {
    expect(slugFromHost("lightfoot.health", root)).toBeNull();
    expect(slugFromHost("www.lightfoot.health", root)).toBeNull();
    expect(slugFromHost("a.b.lightfoot.health", root)).toBeNull();
    expect(slugFromHost("lightfoot-git-main.vercel.app", root)).toBeNull();
    expect(slugFromHost("evil-lightfoot.health", root)).toBeNull();
    expect(slugFromHost(null, root)).toBeNull();
  });

  it("finds the gym in path-based links, the fallback", () => {
    expect(slugFromPath("/join/iron-republic")).toBe("iron-republic");
    expect(slugFromPath("/check-in/iron-republic")).toBe("iron-republic");
    expect(slugFromPath("/gym/members")).toBeNull();
  });

  it("rewrites short paths on a gym's sub-domain", () => {
    expect(rewriteForGym("/join", "iron-republic")).toBe("/join/iron-republic");
    expect(rewriteForGym("/check-in/", "iron-republic")).toBe("/check-in/iron-republic");
    expect(rewriteForGym("/me", "iron-republic")).toBeNull();
  });

  it("prints sub-domain links when the domain is on, path links when it isn't", () => {
    expect(gymLink("iron-republic", "join", "https://x.vercel.app", root)).toBe("https://iron-republic.lightfoot.health/join");
    expect(gymLink("iron-republic", "join", "https://x.vercel.app/", "")).toBe("https://x.vercel.app/join/iron-republic");
    expect(gymLink("iron-republic", "check-in", "https://x.vercel.app", "")).toBe("https://x.vercel.app/check-in/iron-republic");
  });
});

describe("logo upload check", () => {
  it("reads a PNG's size and rejects other bytes", () => {
    const png = new Uint8Array(24);
    png.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
    new DataView(png.buffer).setUint32(16, 512);
    new DataView(png.buffer).setUint32(20, 256);
    expect(pngSize(png)).toEqual({ width: 512, height: 256 });
    expect(pngSize(new TextEncoder().encode("<svg onload=alert(1)></svg>   "))).toBeNull();
  });
});
