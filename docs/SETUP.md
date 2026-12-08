# Setup and working rules

## Run it locally

Needs Node 22 and a Postgres 16 you can throw away (local install or Docker).

```bash
cp .env.example .env          # Prisma CLI reads .env
cp .env.example .env.local    # Next.js reads .env.local
# point DATABASE_URL and DIRECT_URL at your local Postgres, e.g.
#   postgresql://postgres:postgres@localhost:5432/lightfoot
npm install                   # also generates the Prisma client
npm run db:deploy             # apply migrations
npm run db:seed               # sample gym: Iron Republic Fitness, Pune
npm run dev
```

Signing in needs Supabase Auth. Point `NEXT_PUBLIC_SUPABASE_*` at a Supabase project (a staging one,
not production) and set `SUPABASE_SECRET_KEY` and `SEED_PASSWORD` before seeding: the seed then
creates logins for the owner, four trainers and one member (Priya Deshmukh, phone 98220 41187).

## Tests

```bash
TEST_DATABASE_URL=postgresql://postgres:postgres@localhost:5432/lightfoot_test npm test
npm run build && npm run test:e2e
```

Without `TEST_DATABASE_URL` the database tests (tenancy, RLS, member logins) are skipped. CI always runs them.

## Supabase settings (dashboard, once per project)

- Authentication → Sign In / Providers → Email: **on**, "Confirm email": **off** (accounts are made
  by the server already confirmed; nothing is emailed).
- Authentication → Sign In / Providers → "Allow new users to sign up": **off**. Staff and member
  logins are created by the server only. With it on, anyone with the public key can create an
  account; it would have no gym role and see nothing, but there is no reason to allow it.
- Phone provider: leave off until one-time codes are added.

## Vercel

Deploys run from GitHub Actions with the Vercel CLI (`.github/workflows/ci.yml`, job `deploy`), after
the checks pass: every pull request gets a preview, every push to `main` goes to production.
Functions are pinned to Mumbai (`bom1`) in `vercel.json`. We don't use Vercel's own Git integration
because it's connected to a different GitHub account than the one that owns this repository.

One-time setup:

1. **Create the project.** On a computer with Node: `npx vercel login`, then in a clone of this
   repository `npx vercel link` (answer: your Vercel account, "link to existing project?" no, name
   `lightfoot`). This writes `.vercel/project.json` (git-ignored) with `orgId` and `projectId`.
   Or create the project in the Vercel dashboard (Add New → Project → skip the Git import) and copy
   the IDs from Project Settings → General (Project ID) and Account/Team Settings → General (ID).
2. **Create a token.** Vercel → Account Settings → Tokens → Create, scope: your account, no expiry
   or a long one. Copy it once; Vercel won't show it again.
3. **Add three GitHub secrets.** github.com/murali460/lightfoot → Settings → Secrets and variables →
   Actions → New repository secret: `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`.
4. **Add the app's env vars in Vercel** (Project → Settings → Environment Variables), everything in
   `.env.example`, for Production and for Preview. Production uses Lightfoot India
   (`fcnaleraxyczetzxpcgy`). Preview should point at a separate staging Supabase project; until one
   exists, previews share production data, so don't test destructive things there.

Production deploys run `prisma migrate deploy` with Production's `DIRECT_URL` before building.
Previews never migrate. Without the three secrets the deploy job skips itself and CI stays green.

## Rules for code (read before adding a feature)

1. **Never use the bare Prisma client in a page, action or route.** Get `ctx` from
   `requireStaff()` / `requireMember()` (`src/lib/auth/context.ts`) and use `ctx.db`, which is fenced
   to the signed-in gym. A new model with `gymId` must be added to `GYM_SCOPED_MODELS` in
   `src/lib/db/scoped.ts`; a test fails until it is.
2. **Who sees which member is decided in `src/lib/access/`**: use `memberScope(ctx.actor)` in every
   member query. Add gym-level actions to `PERMISSIONS` there, not role checks in screens.
3. **Every schema change is a migration** (`npm run db:migrate -- --name what_changed`). A migration that
   adds a table also enables row-level security on it; the RLS test fails otherwise. CI fails if
   `schema.prisma` and the migrations disagree.
4. **Every change of state writes an event** with `recordEvent()` (`src/lib/events`).
5. **Product rules live in `src/config/rules.ts`**, never as numbers inside features.
6. **The engine is reached only through `getEngine()`** (`src/lib/engine`). It's the stand-in until E1.
7. **Money in paise (integers), time stored in UTC, shown in India time.**

## Member sign-in (no codes yet)

Members sign in with phone number and a password they set at sign-up. A trainer or the owner resets a
forgotten password (`setMemberPassword` in `src/lib/auth/member-accounts.ts`). Under the hood each
phone maps to a fixed address on `MEMBER_LOGIN_DOMAIN` and uses Supabase's email + password sign-in,
because Supabase's phone sign-in needs an SMS provider. When WhatsApp or SMS codes are added, the
same auth user gets a phone and signs in with a code; member rows don't change.
