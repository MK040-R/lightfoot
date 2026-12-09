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

Vercel deploys through its own GitHub integration: every pull request gets a preview, every merge
to `main` goes to production. Functions are pinned to Mumbai (`bom1`) in `vercel.json`.

- **Import:** Vercel → Add New → Project → Import `MK040-R/lightfoot`. Framework: Next.js (detected).
  Leave build and install commands as they are; `vercel.json` sets the build command.
- **Environment variables:** everything in `.env.example`, entered on the Import screen or later under
  Project → Settings → Environment Variables. Production uses Lightfoot India (`fcnaleraxyczetzxpcgy`).
  Preview should point at a separate staging Supabase project; until one exists, previews share
  production data, so don't test destructive things there.
- **Gym addresses (`<gym>.lightfoot.health`):** wildcard domain and DNS, click by click, in
  `docs/GYM_DOMAINS.md`.
- **Migrations:** production builds run `prisma migrate deploy` (using `DIRECT_URL`) before building.
  Preview builds never migrate.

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

## Trainer logins (owner, Trainers screen)

The owner adds a trainer with name, email and a starting password; the server creates the Supabase
login already confirmed (public sign-up stays off) and nothing is emailed. The owner copies the
login details and sends them to the trainer. If that email already has a Lightfoot login (the person
works at another gym too), it is linked as is and its password is not changed. Turning a trainer off
stops them signing in to that gym; their members stay assigned until moved.

## Member import (owner, Settings → Import members)

Excel (.xlsx) or CSV is read in the browser (`read-excel-file`, no upload); only the matched columns
go to the server, which checks every row before anything is written. Members whose phone number is
already in the gym are skipped, so re-running a file is safe. Dates are read day first (05/01/2026 =
5 January). A "Membership ends" column creates a subscription with no plan, for renewal reminders.

## Member door (QR sign-up, intake, installable app)

- **The gym's link** is `https://<domain>/join/<gym-slug>`; print it as a QR code at the front desk.
  The page creates an enquiry (`source = "QR / link"`) and the login on the server, signs the person in and
  sends them to `/welcome` for intake. A lead the trainer already added is claimed instead of
  duplicated, but a record that already holds an intake or a test can't be claimed by phone number
  alone (no codes yet): the trainer sets that member's password.
- **Already signed in at another gym?** The same link shows "Join <gym>" and adds a member record to
  the same login. A number that already has a login is sent to sign in, never re-passworded.
- **Intake** (`src/lib/intake`, form in `src/components/intake/intake-form.tsx`) is shared with the
  trainer side: call `saveIntake(ctx, memberId, input)`; `memberScope` decides who may write.
  Condition keys match the exercise library's contraindication tags where one exists.
- **Health screen** (`src/lib/intake/screen.ts`) is a PLACEHOLDER until the biomechanist signs it:
  chest pain, fainting or dizziness, "exercise only under supervision", uncontrolled blood pressure
  and surgery in the last 3 months make it red; any other answer makes it amber.
- **Consent wording** lives in `src/lib/consent/wording.ts` with a version per text. The movement
  test line has no tick (decided 8 Dec 2026) and is stored as a `test_recording` consent row with
  its wording version. A unit test fails if any copy claims the video isn't kept.
- **Installable:** `src/app/manifest.ts`, `public/sw.js` (offline page only; pages are never served
  from cache), icons in `public/icons` (stand-in footprint icon until there's a logo).

## Memberships and payments (Sales)

- **Plans and PT packages** are set by the owner in Sales → Plans and prices. A price change applies
  to new sales only. "Take off sale" hides a plan from the join screen; members who bought it keep it.
- **Join and pay** (`/gym/members/<id>/sell`, owner or the member's trainer) replaces "Mark as joined".
  It sells a membership, a PT package or both (`sell()` in `src/lib/memberships/service.ts`), with an
  optional discount and any amount paid now; the rest shows as dues. A lead becomes a member, its open
  lead and trial follow-ups are cleared. The same screen renews (starts the day after the latest
  membership ends) and adds PT.
- **Dues** are worked out, never stored: a subscription's agreed price minus its *paid* payments
  (`src/lib/memberships/state.ts`). One payment covering several things is stored as one row per
  subscription with the same time, method and reference; screens show it as one, and undo, confirm and
  reject act on the whole group.
- **Freeze** (owner): pushes the end date (and any renewal already bought) later by the frozen days,
  within the plan's freeze allowance. Unfreezing early gives the unused days back.
- **PT sessions:** owner or trainer taps "Session done" on the member's profile; "Undo" takes one back.
- **Collecting money today:** the owner enters the gym's UPI ID in Sales → Collecting money. Members who
  owe money see the gym's UPI QR with the amount filled in (`/me/pay`), pay in any UPI app and send the
  UTR; staff confirm it once it shows in the gym's account. Money goes straight to the gym; we never
  hold it. Cash, card and bank transfer are recorded by staff.
- **Online payments later:** `collectFor()` in `src/lib/payments/collect.ts` decides how a member pays;
  screens render what it returns. A provider (Razorpay Route with a linked account per gym) adds a
  `checkout` branch there, a webhook that marks `payments.status = paid` with `provider_ref`, and fills
  `payment_accounts.provider*`. No screen changes.
- **Nightly:** `/api/cron/memberships` runs at 01:45 India time (`vercel.json`): memberships past their
  end become ended, members with nothing current become lapsed, freezes start and stop. It needs
  `CRON_SECRET` in Vercel (Settings → Environment Variables, any long random string); Vercel Cron sends
  it automatically. `refreshMemberships()` is safe to run twice.

## Attendance (check-in) and points

- **Gym QR:** owner prints the posters from Members → Check-ins → Check-in QR poster (`/print/qr-posters`):
  the check-in QR (`/check-in/<gym-slug>`) for the entrance, the join QR for the front desk.
- **Member check-in:** scanning the QR, or tapping Check in on Home, asks the phone for its location once.
  The server accepts it if `distance − min(GPS accuracy, 100 m) ≤ 150 m` from the gym's pin
  (`RULES.checkIn`). We store the distance and accuracy, never the coordinates. The QR alone proves
  nothing (anyone can photograph it); the location check is what counts. **The gym needs its latitude
  and longitude set in Settings → Gym profile**, or app check-ins are refused with a message.
- **Staff check-in:** Members → Check-ins (search, Check in, Undo for today), or Mark visit today on the
  member's profile. Trainers can mark only their own members.
- **One visit per member per India day** (unique on `visits(member_id, day)`); the first one earns
  `RULES.checkIn.pointsPerDay` point(s) in `points_ledger` (reason `check_in:<day>`). Undo removes both.
  Lapsed, gone and closed members can't check in.
- **Numbers** (`src/lib/attendance/stats.ts`): last visit, this week, per week (last 4 full weeks plus this
  week so far), visits in the last 30 days, and the week streak: weeks in a row (Mon to Sun) with at least
  `RULES.checkIn.streakMinVisitsPerWeek` visits; the running week never breaks it.

## Member profile

`/gym/members/[id]` has sections: Identity (photo, date of birth and age, gender, emergency contact,
source, app login), Health (intake, screen, consents), Membership (read-only stand-in until payments),
Trainer and PT, Attendance, Movement (placeholder for the movement engine's reports; re-test due 28 days
after the last completed test), Engagement (staff notes, follow-ups, risk flags, activity). Members edit
their own photo, date of birth, gender and emergency contact in Me. Staff notes are never shown to members.

- **Photos** go to the private Supabase Storage bucket `member-photos` (created by the app on first upload,
  600 KB limit), under `<gym-id>/<member-id>/`. The phone shrinks them to 512 px first. Shown through
  one-hour signed links. Needs `SUPABASE_SECRET_KEY`; without it the profile shows initials.

## Alerts, dashboard and one-tap WhatsApp

- **Rules** are in `src/lib/alerts/rules.ts` (pure, unit-tested) with their numbers in `RULES.atRisk` and
  `RULES.alerts` (`src/config/rules.ts`). Kinds: payment due, renewal overdue, not visiting, renewal due,
  trial ending, follow-up due.
- **Data the rules read** comes only through `src/lib/alerts/sources.ts` (visits, subscriptions with price and
  payments, follow-ups). When attendance or payments change shape, change that file.
- **When they run:** nightly at 02:00 India time (Vercel Cron → `/api/cron/alerts`), and whenever the
  dashboard, My day or Alerts opens and the last run is over 15 minutes old. Each run raises new alerts,
  clears ones whose reason went away, keeps the at-risk flags, and moves members between Member and At risk.
- **One-tap WhatsApp** goes through `/gym/alerts/<id>/whatsapp`, which logs the tap in `messages`
  (who, when, which alert) and opens WhatsApp with the text filled in. No WhatsApp API yet.
- **Cron secret (once, in Vercel):** Project → Settings → Environment Variables → Add New. Key `CRON_SECRET`,
  value: any long random string (for example from a password manager), Environments: tick Production only →
  Save, then Deployments → latest production deployment → ⋯ → Redeploy. Without it the nightly run is
  refused, and alerts only refresh when someone opens the app.
