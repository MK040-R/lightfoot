/**
 * Per-gym web addresses: <gym-slug>.lightfoot.health, the way Vercel gives each project
 * <project>.vercel.app. Pure functions; used by src/proxy.ts and when we print links and QRs.
 *
 * ROOT_DOMAIN (NEXT_PUBLIC_ROOT_DOMAIN) switches it on. Leave it empty until the wildcard domain
 * works (docs/GYM_DOMAINS.md): until then every link stays path-based (/join/<slug>), and the
 * path-based routes keep working after it is on too.
 */

/** Sub-domains that are ours, never a gym. */
export const RESERVED_SUBDOMAINS = new Set(["www", "app", "api", "admin", "members", "staging", "preview", "mail", "docs", "status", "help"]);

export const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{0,46}[a-z0-9])?$/;

export function rootDomain(): string {
  return (process.env.NEXT_PUBLIC_ROOT_DOMAIN ?? "").trim().toLowerCase().replace(/^\.+|\/+$/g, "");
}

/**
 * The gym slug a host name points at, or null. `iron-republic.lightfoot.health` → `iron-republic`.
 * `iron-republic.localhost:3000` works too, for trying it locally without DNS.
 */
export function slugFromHost(host: string | null | undefined, root = rootDomain()): string | null {
  if (!host) return null;
  const name = host.toLowerCase().replace(/:\d+$/, "").replace(/\.$/, "");
  for (const base of [root, "localhost"].filter(Boolean)) {
    if (!name.endsWith(`.${base}`)) continue;
    const sub = name.slice(0, -(base.length + 1));
    if (!sub || sub.includes(".") || RESERVED_SUBDOMAINS.has(sub) || !SLUG_RE.test(sub)) return null;
    return sub;
  }
  return null;
}

/** The gym slug in a path-based public link: /join/<slug> or /check-in/<slug>. */
export function slugFromPath(pathname: string): string | null {
  const m = /^\/(?:join|check-in)\/([^/?#]+)/.exec(pathname);
  const slug = m?.[1]?.toLowerCase();
  return slug && SLUG_RE.test(slug) ? slug : null;
}

/**
 * Where a request on a gym's own sub-domain really goes. Short paths read better on posters:
 * iron-republic.lightfoot.health/join → /join/iron-republic. Returns null when nothing changes.
 */
export function rewriteForGym(pathname: string, slug: string): string | null {
  if (pathname === "/join" || pathname === "/join/") return `/join/${slug}`;
  if (pathname === "/check-in" || pathname === "/check-in/") return `/check-in/${slug}`;
  return null;
}

/**
 * A public link for a gym. With the wildcard domain on: https://<slug>.<root>/join.
 * Without it: <fallbackBase>/join/<slug>.
 */
export function gymLink(slug: string, kind: "home" | "join" | "check-in", fallbackBase: string, root = rootDomain()): string {
  if (root) return `https://${slug}.${root}${kind === "home" ? "" : `/${kind}`}`;
  const base = fallbackBase.replace(/\/$/, "");
  return kind === "home" ? `${base}/login?as=member` : `${base}/${kind}/${slug}`;
}

/** Shown in settings: the address the gym gets (or will get once the domain is on). */
export function gymHostLabel(slug: string, root = rootDomain()): string {
  return `${slug}.${root || "lightfoot.health"}`;
}
