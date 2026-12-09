import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { rewriteForGym, slugFromHost, slugFromPath } from "@/lib/brand/host";
import { GYM_HEADER, HOST_GYM_HEADER } from "@/lib/brand/headers";

/**
 * 1. Works out which gym the request is for, so every screen wears that gym's brand:
 *    from the sub-domain (iron-republic.lightfoot.health) or, as a fallback, from a path-based public
 *    link (/join/iron-republic, /check-in/iron-republic). Passed on as a request header; anything a
 *    browser sends in that header is dropped first.
 * 2. On a gym sub-domain, short paths are rewritten: /join → /join/<slug>, /check-in → /check-in/<slug>.
 * 3. Refreshes the Supabase session cookie. Route protection happens in layouts via
 *    requireStaff()/requireMember(), next to the data, not here.
 */
export async function proxy(request: NextRequest) {
  const hostSlug = slugFromHost(request.headers.get("host"));
  const slug = hostSlug ?? slugFromPath(request.nextUrl.pathname);

  const headers = new Headers(request.headers);
  headers.delete(GYM_HEADER);
  headers.delete(HOST_GYM_HEADER);
  if (slug) headers.set(GYM_HEADER, slug);
  if (hostSlug) headers.set(HOST_GYM_HEADER, hostSlug);

  const target = hostSlug ? rewriteForGym(request.nextUrl.pathname, hostSlug) : null;
  const pass = () => {
    if (!target) return NextResponse.next({ request: { headers } });
    const url = request.nextUrl.clone();
    url.pathname = target;
    return NextResponse.rewrite(url, { request: { headers } });
  };

  let response = pass();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return response;

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        // request.cookies.set updates the Cookie header on the request; carry it into the forwarded headers.
        headers.set("cookie", request.headers.get("cookie") ?? "");
        response = pass();
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  await supabase.auth.getClaims();
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|sw.js|offline.html|icons/|equipment/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
