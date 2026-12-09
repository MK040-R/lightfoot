# Gym web addresses: `<gym>.lightfoot.health`

Every gym gets its own address, the way every Vercel project gets `<project>.vercel.app`:

| What | Address |
| --- | --- |
| Member app and sign-in | `https://iron-republic.lightfoot.health` |
| Join (QR at the front desk) | `https://iron-republic.lightfoot.health/join` |
| Check-in (QR by the entrance) | `https://iron-republic.lightfoot.health/check-in` |

The part before `.lightfoot.health` is the gym's slug (Settings → Brand shows it). The app reads it in
`src/proxy.ts` and wears that gym's brand on every screen. The old path-based links
(`/join/iron-republic`, `/check-in/iron-republic`) keep working, so posters already printed stay valid.

Nothing changes until the switch in step 4 is set. Until then posters and links use the current address.

---

## What you do (about 20 minutes, then up to a few hours of waiting for DNS)

You need: the `lightfoot.health` domain bought at a registrar (the company you paid for it, e.g.
GoDaddy, Namecheap, Hostinger, Cloudflare), and the Vercel project for `MK040-R/lightfoot`.

Vercel can only issue the security certificate for `*.lightfoot.health` if it controls the domain's
DNS. So the recommended way is **Option A: move the domain's DNS to Vercel**. If something else
already uses this domain's DNS (for example Google Workspace email), Option A still works, you just
re-add those records in Vercel (step A3). Only use Option B if you can't change nameservers.

### Option A (recommended): use Vercel's nameservers

**A1. Add the domain to the Vercel project**

1. Open https://vercel.com and sign in with GitHub (account MK040-R).
2. Click the **lightfoot** project.
3. Click **Settings** (top tab bar), then **Domains** (left menu).
4. Click **Add Domain** (top right of the Domains page).
5. Type `lightfoot.health` and click **Save** (or **Add**).
6. If it asks whether to also add `www.lightfoot.health` with a redirect, choose the option that adds
   `www.lightfoot.health` **redirecting to** `lightfoot.health`. Environment: **Production**.
7. Click **Add Domain** again, type `*.lightfoot.health` (with the star and dot) and click **Save**.
   Environment: **Production**. No redirect.

Both new rows will say **Invalid Configuration**. That's expected until step A2.

**A2. Point the domain to Vercel at your registrar**

1. In Vercel, click the `*.lightfoot.health` row. It shows "Change your nameservers" with two values:
   `ns1.vercel-dns.com` and `ns2.vercel-dns.com`. Keep this tab open.
2. In a new tab, sign in to your registrar and open the domain `lightfoot.health`.
3. Find **Nameservers** (GoDaddy: **DNS** → **Nameservers** → **Change Nameservers** → **I'll use my own
   nameservers**. Namecheap: **Domain List** → **Manage** → **Nameservers** dropdown → **Custom DNS**.
   Hostinger: **Domains** → **Manage** → **DNS / Nameservers** → **Change Nameservers**).
4. Delete the existing nameservers and enter exactly:
   - `ns1.vercel-dns.com`
   - `ns2.vercel-dns.com`
5. Click **Save** (GoDaddy asks you to tick "I agree" and **Continue**).

**A3. Re-add any other records (only if the domain already sends or receives email)**

When nameservers move, the registrar's DNS records stop counting. If you use email on
`@lightfoot.health`, copy its MX and TXT records first, then add them in Vercel:
Vercel dashboard → **Domains** (top menu, team level, not the project) → `lightfoot.health` →
**DNS Records** tab → **Add Record**, one per record (Type, Name, Value exactly as at the registrar).
If there's no email on the domain yet, skip this.

**A4. Wait and check**

Nameserver changes usually take 30 minutes to a few hours (up to 48). Back in the project's
**Settings → Domains**, both rows turn to **Valid Configuration** with a green tick, and Vercel issues
the certificate by itself. Check by opening `https://iron-republic.lightfoot.health/join` in a
browser: you should see the Iron Republic sign-up page.

### Option B: keep your registrar's DNS (only if you can't change nameservers)

1. Do **A1** above.
2. Vercel dashboard → **Domains** (team level) → `lightfoot.health` → **DNS Records** tab → click
   **Set up Vercel DNS**. Do **not** change nameservers at the registrar.
3. At your registrar's DNS page, click **Add Record** three times:

   | Type | Name (host) | Value | TTL |
   | --- | --- | --- | --- |
   | NS | `_acme-challenge` | `ns1.vercel-dns.com.` | default |
   | NS | `_acme-challenge` | `ns2.vercel-dns.com.` | default |
   | CNAME | `*` | `cname.vercel-dns-0.com.` | default |

   Some registrars want the full name: `_acme-challenge.lightfoot.health`. Keep the trailing dot if the
   form accepts it. The two NS records let Vercel prove it owns the domain for the certificate; the
   CNAME sends every gym address to Vercel.
4. For `lightfoot.health` itself, use the record Vercel shows on its row (an **A** record, Name `@`).
5. Leave these records in place for good: Vercel renews the certificate through them.

### Step 4 (both options): switch the app over

Do this only after `https://iron-republic.lightfoot.health/join` opens in step A4.

1. Vercel → **lightfoot** project → **Settings** → **Environment Variables**.
2. Click **Add New** (or **Add Environment Variable**).
3. **Key**: `NEXT_PUBLIC_ROOT_DOMAIN`. **Value**: `lightfoot.health` (no `https://`, no slash).
4. **Environments**: tick **Production** only. Leave **Preview** and **Development** unticked.
   Leave **Sensitive** off (the value is public).
5. Click **Save**.
6. Go to the **Deployments** tab, click the **⋯** menu on the top (latest Production) deployment and
   choose **Redeploy**, then **Redeploy** again in the dialog. `NEXT_PUBLIC_` values are baked in at
   build time, so a redeploy is required.

After the redeploy, Settings → Brand says "Live", and **Members → Check-ins → Print QR posters** prints
`iron-republic.lightfoot.health/check-in` and `/join`. Reprint the posters at your leisure; the old ones
still work.

No Supabase change is needed: sign-in is phone or email plus password, with no email links that
would need an allowed-redirect list.

---

## How it behaves (for whoever maintains it)

- `src/lib/brand/host.ts`: `slugFromHost` reads the gym from the host. Reserved names (`www`, `app`,
  `api`, `admin`, `members`, …) are never a gym. `*.localhost` works locally without DNS:
  `http://iron-republic.localhost:3000`.
- `src/proxy.ts` sets the gym as a request header (any copy sent by a browser is dropped first) and
  rewrites `/join` → `/join/<slug>`, `/check-in` → `/check-in/<slug>`.
- On a gym's sub-domain only roles at that gym count (`src/lib/auth/context.ts`). Sign-in cookies are
  host-only (no `Domain` attribute), so a session on one gym's address isn't sent to another gym's.
- Vercel preview deployments (`*.vercel.app`) can't have per-gym sub-domains; they use the path links.
- Later, if many gyms let tenants publish their own content, consider listing `lightfoot.health` on
  the Public Suffix List (see Vercel's multi-tenant guide). Not needed while only we write the pages.

## Later: a gym's own domain (not built)

A gym may want `app.ironrepublic.in`. Plan: the owner types it in Settings → Brand, we add it to the
Vercel project through the Vercel API (`projectsAddProjectDomain`), show the owner the one CNAME
record to add at their registrar, poll until Vercel reports it configured, then map that host to the
gym in `src/proxy.ts` (a `gym_domains` table). Each custom domain gets its own certificate
automatically.

Sources: [Vercel: configuring domains for multi-tenant apps](https://vercel.com/docs/platforms/multi-tenant-platforms/configuring-domains),
[Vercel: wildcard domain without Vercel nameservers](https://vercel.com/kb/guide/wildcard-domain-without-vercel-nameservers).
