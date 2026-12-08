# Lightfoot: pilot implementation plan

Draft v1 · 2026-12-08

Sources:
- [docs/BRD.md](BRD.md) (BRD v0.4): requirements, user journeys, product rules
- The user flows and module map (Claude artifact, 8 Dec 2026): every journey drawn
- The clickable prototype (`web-app/movement-intelligence-web` in the project files): screens for owner, trainer and member
- `pgmills/healthmate`, `docs/implementation-plan.md`: the movement engine. This plan uses the same stack so that code and people can move between the two repositories.

---

## 1. Goal and scope

Build the app that gyms run Lightfoot on: one web app for owners, trainers and members, hosted in India, that carries a member through the loop **test, convert, train, re-test, renew**. The movement test itself runs in the separate movement engine (`pgmills/healthmate`), which this app calls.

The pilot is meant to show that a gym converts more trial visitors, sells more PT and keeps more members when every member is measured. Ten gyms, set up on a call with us.

**In scope**
- Gyms and three roles (owner, trainer, member), with trainers seeing only their assigned members
- Gym setup: profile, hours, equipment, trainers, Excel import of existing members
- Leads and trials: add in under 20 seconds, follow-ups, funnel by source
- Self sign-up by QR code or link; by WhatsApp "JOIN" once the gym's number is connected
- Intake (height, weight, goal, health conditions), health screen, consent
- Tests through the engine: start, capture on the engine's camera page, results back, report
- Report: strengths first, at most 3 focus areas, video playback for the trainer
- Conversion: membership plans and PT packages, plan track or PT track, payments (manual first, then online)
- Plans: drafted from results, goal, health conditions and the gym's equipment; trainer approves
- Member app with no download: Home, Plan, Book, Progress, Me
- Session logging, "This hurt" pain reports and their alert rules
- Trainer profiles and PT slot booking
- Re-test clock (every 4 weeks, weekly quick check for PT), due lists, member re-test requests
- Location check-in with points and gym-funded rewards
- Nightly at-risk rules, offers, renewals, win-back
- WhatsApp alerts, one-tap trainer messages, the gym's inbox, campaigns and credits
- Owner dashboard with widgets, weekly digest and monthly summary
- Member data download and erasure

**Out of scope for the pilot**
- Measuring movement. That is the engine's job; this app never sees pose data or processes video.
- Self-recorded tests by members at home
- Classes and class booking, WhatsApp QR check-in, biometric and billing connectors (add-ons after the pilot)
- Predictive risk model (needs months of history)
- Native apps in the Play Store or App Store
- Accounting, payroll, inventory, a front desk role
- Gyms setting themselves up without a call from us

---

## 2. Architecture

### Stack

The same stack as the engine, with the additions a gym product needs.

| Layer | Choice | Notes |
|---|---|---|
| Frontend | Next.js 16 (App Router, TypeScript), Tailwind CSS, shadcn/ui, lucide icons | One app for all three roles. Owner side works on laptop and phone; trainer and member sides are phone first. |
| Member app | The same Next.js app, installable from the browser (web app manifest and a small service worker) | Opens from a link, "Add to home screen" gives an icon. Must work on Android Chrome **and** iPhone Safari, because members bring their own phones. |
| Hosting and API | Vercel, with functions pinned to **Mumbai (`bom1`)** | Vercel functions default to Washington D.C., so the region must be set, next to the database |
| Database, auth, storage | Supabase project **Lightfoot India** (`fcnaleraxyczetzxpcgy`, `ap-south-1` Mumbai) | Postgres, Supabase Auth, private storage buckets, signed URLs |
| ORM | Prisma 7 with `@prisma/adapter-pg` | All database reads and writes, from server code only. **Prisma Migrate owns the schema.** |
| Sign-in | Supabase Auth. Staff: email and password. Members: phone number and a password set at sign-up; trainer resets a forgotten one (decided 8 Dec 2026). One-time codes come later. | Supabase sends WhatsApp codes only through Twilio or Twilio Verify. Plain SMS in India needs DLT registration of the sender and templates. |
| Scheduled jobs | Vercel Cron calling protected route handlers | Nightly rules at 02:00 India time; digests weekly and monthly |
| Messaging | WhatsApp Business Platform, one number per gym, through Meta directly or a partner (to choose) | Until a gym's number is live, messages become one-tap links that open WhatsApp on the trainer's own phone |
| Payments | Wave 2: recorded by the owner. Wave 4: payment links on WhatsApp (provider to choose) | Amounts stored in paise as whole numbers |
| Movement engine | `pgmills/healthmate`, called over HTTPS | See section 4. A stand-in engine in this repo follows the same contract. |
| Excel import | SheetJS in the browser, rows validated on the server | |
| Tests | Vitest (unit and integration), Playwright (end to end) | Same tools as the engine |

### Data flow

```
Member's phone        Trainer's phone         Vercel (Next.js, bom1)          Supabase (Mumbai)     Movement engine
──────────────        ───────────────         ──────────────────────          ─────────────────     ───────────────
Sign up, OTP ───────────────────────────────▶ Auth ───────────────────────▶   auth
Intake, consent ────────────────────────────▶ server action ──────────────▶   Postgres
                      Start test ───────────▶ engine client ─────────────────────────────────────▶  start session
                      ◀──────────────────────  capture link  ◀───────────────────────────────────── session id + link
                      Records on the engine's page ──────────────────────────────────────────────▶  video, scores
                                              results webhook ◀──────────────────────────────────── signed results
                                              (verify, save)  ─────────────▶   Postgres
Report, plan ◀────────────────────────────── server-rendered pages ◀──────   Postgres
                      Video playback ◀───────  fresh link from the engine ◀──────────────────────── signed URL
Check in (location) ────────────────────────▶ server action ──────────────▶   visits, points
                                              Vercel Cron, nightly ───────▶   risk flags, re-test clock
WhatsApp alert ◀──────────────────────────────  message outbox ───▶ WhatsApp Business Platform
```

### Design rules

1. **Every gym's data is fenced off.** Every table that belongs to a gym has a `gym_id` column. Server code never queries with the bare Prisma client: it uses a gym-scoped client, built from the signed-in user, that adds `gym_id` to every read and write through a Prisma client extension. A test checks that every model with `gym_id` is covered. The exercise library is the only shared table.
2. **Database access only through Prisma on the server,** as in the engine. Route handlers and server actions check the Supabase session, then query with Prisma. Prisma connects as the database owner, so row-level security doesn't restrict it; every table still gets row-level security turned on **with no policies**, added as SQL in the first migration, so Supabase's public REST API can't read anything. The browser talks to Supabase only to sign in.
3. **Who can see what is decided in one place.** A small set of permission checks in `lib/access/` (owner sees the whole gym; trainer sees assigned members; member sees only themselves) is called by the data layer, never left to the screens.
4. **The engine is an outside service.** All calls go through one typed client in `lib/engine/`. The app sends an anonymous member id, never a name or phone number, and stores only the engine's ids, scores and links. A stand-in engine with the same interface lets everything be built and tested before the real engine is ready.
5. **Video never passes through Vercel, or through this app at all.** Videos live in the engine's storage. The app asks the engine for a short-lived link each time a trainer plays one.
6. **Results are trusted only when signed.** The engine signs each results message with the gym's secret. The app checks the signature, and saving the same session twice changes nothing.
7. **Product rules live in code, in one versioned config.** At-risk rules, re-test cadence, the 14-day re-test gate, check-in radius and points, pain thresholds, follow-up days: all in `config/rules.ts`, with a version stored next to every decision they make. Gyms can't change the at-risk rules. The biomechanist's pain thresholds replace the placeholders there.
8. **Every change of state writes an event.** Status changes, tests, plans, visits, bookings, payments and messages each add a row to `events`. The dashboard, digests, pilot metrics (before and after numbers) and audit trail all read from it.
9. **One outbox for every message.** Nothing sends WhatsApp directly. Code adds a row to `messages`; a sender checks the member's alert settings, the gym's credits and whether the gym's number is live, then sends it or turns it into a one-tap link for the trainer.
10. **Time in UTC, shown and scheduled in India time.** Money in paise as whole numbers.
11. **Consent is stored with its wording.** Each consent row keeps the kind, the answer, the time, how it was given, and the wording version. Erasure deletes the member's app data, asks the engine to delete their videos and skeleton data, and keeps one audit entry.
12. **Screens are ported from the prototype,** not redesigned. shadcn/ui components, phone first.

### Suggested project structure

```
app/
  (auth)/login, (auth)/verify            staff and member sign-in
  join/[gymSlug]                         self sign-up from QR or link
  (owner)/dashboard, leads, members, members/[id], schedule, sales, tests,
          trainers, messages, settings
  (trainer)/day, members, members/[id], schedule, tests, messages
  (member)/home, plan, book, progress, me
  api/engine/results                     signed results from the engine
  api/whatsapp/webhook                   incoming messages, delivery receipts
  api/payments/webhook                   payment confirmations (wave 4)
  api/cron/nightly, api/cron/digest      scheduled jobs
lib/
  db/          Prisma client, gym-scoped extension
  access/      who can see and do what
  engine/      engine client, stand-in engine, results verification
  rules/       at-risk, re-test clock, re-test gate, pain, points, follow-ups (pure TypeScript)
  plans/       plan engine (pure TypeScript) and the exercise library loader
  messages/    outbox, templates, WhatsApp sender, one-tap links
  payments/    manual payments, then the payment provider
  events/      event writer and the queries behind dashboard widgets
  import/      Excel parsing and validation
  supabase/    auth clients
config/rules.ts                          versioned product rules
data/exercise-library.json               the 55 exercises
prisma/schema.prisma, prisma/migrations/ schema, RLS, seed
docs/                                    BRD, this plan, setup guide, runbooks
```

---

## 3. Key flows

### 3.1 Gym setup (on a call with us)
1. We create the gym and its owner account.
2. Owner adds the gym profile, hours and location (for check-in), trainers and the equipment checklist.
3. Owner uploads the member list from Excel. The app shows rows it can't read before importing anything.
4. Owner sets membership plans, PT packages and trainer profiles.
5. Later: connect the gym's WhatsApp number, choose add-ons and rewards.

### 3.2 Sign-up
- **Trainer-led:** owner or trainer adds a lead with name, phone and source. On the trial day the trainer does intake and consent on their own phone.
- **Self sign-up:** member scans the gym's QR code or opens its link (`/join/<gym>`), enters name and phone, confirms the one-time code, answers the four questions, sees the consent line, then books a slot or chooses walk-in. The app offers "Add to home screen". The trainer checks the answers in a minute before testing.
- **Health screen:** red pauses tests until clearance is noted; amber flags restricted tests; green goes ahead.

### 3.3 Test through the engine
1. Trainer taps Start test on the member's profile. The app picks the tests (core plus goal tests from the engine's catalogue) and calls the engine's start-test call.
2. The engine returns a session id and a one-time capture link. The app opens it on the trainer's phone.
3. The trainer records the tests on the engine's camera page, then lands back in the app on a "waiting for results" screen.
4. The engine sends signed results. The app saves them, builds the report (strengths first, at most 3 focus areas) and shows it.
5. Target: tests started to report in hand in under 10 minutes.

### 3.4 Convert
1. On the report screen, the trainer or owner offers a membership or membership plus PT.
2. **Plan track:** member picks a plan; payment is recorded; the plan engine drafts a workout plan; the trainer approves it.
3. **PT track:** member picks a PT package and a trainer from profiles; payment is recorded; member books the first slots; the trainer builds the plan.
4. Not yet: the member stays a trial, with one-tap follow-ups. Trial ends unpaid: they move to the lost-trial list.

### 3.5 Train
1. Member opens Plan: today's workout, gym or home version, tick each exercise done.
2. "This hurt" records the body area and a score from 0 to 10 and follows the pain rules (red symptoms stop the plan; 7 to 10 removes exercises for that area; the same area twice in 14 days refers to a physio).
3. PT members book and cancel slots in Book.
4. Check-in from Home: accepted within about 150 m of the gym, 1 point a day.

### 3.6 Re-test
1. The nightly job moves each member's assessment clock: due soon 7 days before 4 weeks, then due, then overdue 7 days late. PT members also come due for a weekly quick check.
2. Due members appear in the trainer's My day list and get a WhatsApp invite.
3. The trainer runs the re-test through the engine when the member is in.
4. The app shows before and after, with attendance beside it, and drafts a new plan version for the trainer to approve. Flat results ask the trainer for a reason.
5. Member re-test requests: refused automatically if the last test was under 14 days ago (trainer can override), otherwise queued for the trainer, escalated to the owner after 72 hours.

### 3.7 Renew and keep
1. Nightly at 02:00 India time: flag members with no visit in 7 days, or whose membership or trial ends within 7 days and isn't renewed.
2. Flagged members appear on the trainer list and the owner dashboard, with a one-tap message carrying their latest progress card and an offer (plan upgrade, PT trial, renewal deal).
3. Renewal: paid through a WhatsApp payment link (wave 4) or recorded by the owner.
4. End date passes unpaid: the member lapses (plan and check-in off, reports kept, re-test clock paused) and win-back messages go out on day 3, 14 and 30. Back after more than 8 weeks: fresh baseline.
5. Owner pause for travel or injury freezes both clocks and the risk rules.

### 3.8 Data rights
- **Download:** member taps Download in Me and gets their reports, plan history and profile.
- **Erasure:** member asks; the app deletes their data, calls the engine to delete their videos and skeleton data, and keeps one audit entry.

---

## 4. Movement engine connection

**Connect now, with the one test the engine has.** The hard part of connecting (sign-in across two systems, opening the camera page from the app, getting results back, videos, deletion) is the same for 1 test or 15. Waiting for the biomechanist's list would push wave 2 into February and miss the January rush of new joiners. Each later test is then a catalogue entry, not app work.

The engine today is a standalone app with its own trainer login. To serve Lightfoot it needs the changes below. Who makes them is an open decision (section 15).

**Calls from the app to the engine** (each carries the gym's engine key)

| Call | What it does |
|---|---|
| List tests | Returns the test catalogue: key, version, name, type, camera view, what it measures, instructions |
| Start test | Takes an anonymous member id, test keys and a return address; returns a session id and a one-time capture link |
| Get results | Returns a session's results again, if a webhook was missed |
| Video link | Returns a short-lived link to one test's video |
| Training opt-in | Marks a member's videos as usable, or not usable, for model training |
| Delete member | Deletes a member's videos, skeleton data and results |

**From the engine to the app:** a signed results message per session, with each test's scores, quality notes, a summary, and references to the video and skeleton data. The engine retries if the app doesn't answer.

**Changes in the engine:** per-gym keys and data separation; the start-test call and one-time capture links that skip the engine's own login; the signed results message with retries; the test catalogue as data, with one general measuring routine for each test type (range of motion, reps in a fixed time, reps or hold to failure); the video calls above; and its database and storage moved to Mumbai if they're elsewhere.

**Order:** the app is built against the stand-in engine (waves 1 and 2). When the engine's changes are merged, a setting switches the app to the real engine and the contract tests run against it. The overhead squat is the first catalogue entry; the biomechanist's tests are added from 15 December without app changes.

---

## 5. Screens

Ported from the prototype. Full screen list per role: [BRD section 10](BRD.md#10-navigation-by-role).

| Role | Navigation | Notes |
|---|---|---|
| Owner | Dashboard · Leads · Members · Schedule · Sales · Tests · Trainers · Messages · Settings | Sidebar on laptop; bottom bar on phone: Home, Members, +, Schedule, More |
| Trainer | My day · My members · Schedule · Tests · Messages | Phone first; only assigned members |
| Member | Home · Plan · Book · Progress · Me | App with no download; sign-up sits outside the navigation |

---

## 6. Data model (Prisma on Supabase Postgres)

The schema lives in `prisma/schema.prisma`, and Prisma Migrate creates and changes the tables in the `public` schema. Supabase owns the `auth` and `storage` schemas. Every table except `users` and `exercises` has `gym_id`.

| Area | Table | Key columns |
|---|---|---|
| People | `gyms` | id, name, slug, address, latitude, longitude, timezone, whatsapp_number, whatsapp_status, add_ons (jsonb), engine_key (encrypted) |
| | `users` | id (= `auth.users.id`), phone, email, name |
| | `staff` | id, gym_id, user_id, role (`owner` / `trainer`), active, photo_path, bio, specialities, pt_price_paise |
| | `members` | id, gym_id, user_id (empty until they sign in), name, phone, source, status (`enquiry` / `trial` / `active` / `at_risk` / `lapsed` / `gone` / `paused` / `closed`), track (`plan` / `pt`), trainer_id, engine_member_id (random), paused_until, alert_settings (jsonb), training_opt_in |
| | `follow_ups` | id, gym_id, member_id, due_at, kind, done_at, done_by |
| Intake | `intakes` | id, gym_id, member_id, height_cm, weight_kg, goal (4 options), conditions (jsonb), screen (`green` / `amber` / `red`), clearance_noted_at |
| | `consents` | id, gym_id, member_id, kind, granted, wording_version, given_via, given_at |
| Tests | `test_sessions` | id, gym_id, member_id, trainer_id, engine_session_id (unique), kind (`baseline` / `retest` / `quick_check` / `floor_check` / `requested`), status, started_at, completed_at |
| | `test_results` | id, gym_id, session_id, test_key, test_version, scores (jsonb), quality_notes, video_ref, skeleton_ref |
| | `reports` | id, gym_id, session_id, strengths (jsonb), focus_areas (jsonb), rules_version |
| | `retest_requests` | id, gym_id, member_id, requested_at, outcome, escalated_at |
| Selling | `membership_plans`, `pt_packages` | id, gym_id, name, duration_days or sessions, price_paise, active |
| | `subscriptions` | id, gym_id, member_id, plan_id or package_id, starts_on, ends_on, sessions_total, sessions_used, status |
| | `payments` | id, gym_id, member_id, subscription_id, amount_paise, method, reference, recorded_by, paid_at |
| | `offers` | id, gym_id, member_id, kind, sent_at, outcome |
| Training | `exercises` (shared) | id, key, name, pattern, equipment, contraindications (jsonb), home_alternative |
| | `gym_equipment` | gym_id, equipment_key |
| | `workout_plans`, `plan_versions` | id, gym_id, member_id, version, source_session_id, content (jsonb), status (`draft` / `approved`), approved_by |
| | `session_logs` | id, gym_id, member_id, plan_version_id, date, location (`gym` / `home`), exercises_done (jsonb) |
| | `pain_reports` | id, gym_id, member_id, exercise_key, body_area, score, red_symptoms, action_taken |
| Booking | `trainer_slots`, `bookings` | id, gym_id, trainer_id, starts_at, ends_at; booking: slot_id, member_id, status |
| Attendance | `visits` | id, gym_id, member_id, at, method (`app` / `trainer`), distance_m |
| | `points_ledger`, `rewards`, `redemptions` | member, points, reason; reward name and cost; redemption status |
| Keep | `risk_flags` | id, gym_id, member_id, rule, raised_on, cleared_on |
| Messaging | `messages` | id, gym_id, member_id, direction, template_key, body, status, cost_paise, sent_at |
| | `templates`, `credit_ledger` | template text and category; credits bought and spent |
| Audit | `events` | id, gym_id, actor_id, type, subject_type, subject_id, data (jsonb), at |

**Storage buckets** (private): `gym-assets` (logos, trainer photos), `imports` (uploaded Excel files, deleted after import), `exports` (member data downloads, short-lived). Test videos are not here; they stay in the engine.

**Access rules**
- Every read and write goes through server code: check the Supabase session, find the user's role in that gym, then query through the gym-scoped Prisma client.
- Row-level security on for every table with no policies, so the public API can't read them.
- Storage buckets are private; the server issues short-lived signed URLs.

**Connection strings:** `DATABASE_URL` (Supabase connection pooler, used at runtime on Vercel) and `DIRECT_URL` (direct connection, used by `prisma migrate`), as in the engine.

---

## 7. Background jobs

| Job | When (India time) | What it does |
|---|---|---|
| Nightly rules | 02:00 daily | At-risk flags, assessment clock, lapse on end date, lead closing after 14 silent days |
| Follow-ups | 08:00 daily | Queues lead follow-ups (day 1, 3, 7), day 14 nudge, win-back (day 3, 14, 30) |
| Message sender | Every few minutes | Sends the outbox within each gym's credits and the member's alert settings |
| Digest | Monday 08:00, and the 1st of each month | Owner summary on WhatsApp |
| Video retention | Monthly, after the pilot | Asks the engine to delete all but the latest video for members who didn't opt in |

Each job is a route handler protected by a secret that Vercel Cron sends, and each is safe to run twice.

---

## 8. Milestones and timeline

These estimates assume one developer working with Claude, and they are guesses until wave 1 shows the real pace. Engine work (E1) runs alongside, by whoever makes the engine changes.

| Milestone | Work | Exit criteria | Estimate |
|---|---|---|---|
| **W0: Foundations** | Repository scaffold (Next.js, Tailwind, shadcn/ui), Prisma 7 against Lightfoot India, first migration with RLS, Vercel project in `bom1`, preview deployments, CI running Vitest and Playwright. Sign-in spike: phone code on Android and iPhone, provider chosen. Stand-in engine. | A pull request deploys a preview that signs a member in with a phone code, and CI is green | 3 days, from 9 Dec |
| **W1: Foundation and sign-up** | Gyms, staff, roles and the gym-scoped client. Gym setup, equipment, trainers. Excel import. Leads, members, follow-ups. Self sign-up by QR and link. Intake, health screen, consent. Member app shell with Home and Me, installable. | An owner sets up a gym and imports members; a member signs up from a QR code and finishes intake on their phone; a trainer sees only their own members | to 19 Dec |
| **E1: Engine opened up** | The engine changes in section 4, the squat as the first catalogue entry, data in Mumbai | The app's contract tests pass against the real engine | parallel, to early Jan |
| **W2: Test and convert** | Engine client, Tests screens, report, video playback, training opt-in card. Membership plans, PT packages, conversion to either track, payments recorded by the owner. | A trainer takes a trial visitor from sign-up to report on the spot, and the owner converts them on either track | 15 Dec to 9 Jan |
| **W3: Train and re-test** | Plan engine and trainer approval, member Plan and Progress, session log, pain reports. Trainer profiles, PT slots and booking. Assessment clock, due lists, re-test requests, trainer My day. Biomechanist's tests added in the engine as they're ready. | A member trains from an approved plan; a re-test produces a before and after card and a new plan version. **The pilot starts here.** | 12 to 30 Jan |
| **W4: Renew and keep** | Online payments, renewals and upgrades. Location check-in, points, rewards. Nightly at-risk rules, offers, win-back. Owner dashboard on live data, digests. Messages inbox, templates, campaigns, credits. | The at-risk list fills itself nightly, a member renews from a WhatsApp link, and the dashboard shows real numbers | February |

The WhatsApp number application and template approvals take days to weeks, so that paperwork starts during W2 even though most messaging lands in W4.

---

## 9. Testing

- **Unit tests (Vitest):** every rule in `lib/rules` and `config/rules.ts` (at-risk, assessment clock, re-test gate, pain, points, follow-up days), the plan engine against the exercise library and health exclusions, money and date helpers.
- **Tenancy tests:** every Prisma model with `gym_id` is covered by the gym-scoped extension; a trainer can't read another trainer's member; no user can read another gym's rows. These run on every pull request.
- **Integration tests:** server actions and route handlers against local Supabase in Docker, as in the engine. Engine results with a bad signature are refused; the same results twice save once.
- **Contract tests:** the engine client against the stand-in engine, then against the real engine once E1 lands.
- **End-to-end tests (Playwright):** the loop on phone-sized screens with the stand-in engine: QR sign-up, intake, test, report, convert, plan, re-test.
- **Device testing:** the member app on a mid-range Android phone (Chrome) and an iPhone (Safari), including "Add to home screen" and location permission for check-in.

---

## 10. Deployment and accounts

- **Environments:**
  - **Local:** `next dev` plus local Supabase in Docker. `next dev --experimental-https` when testing location or the camera hand-off on a phone.
  - **Preview:** a Vercel preview for each pull request, on a separate staging Supabase project in Mumbai (to create).
  - **Production:** Lightfoot India (`fcnaleraxyczetzxpcgy`), on the custom domain.
- **Accounts** (owned by us): GitHub (`murali460/lightfoot`), Vercel Pro (Hobby is for non-commercial use only), Supabase Pro (free projects pause), the domain, the WhatsApp provider, the payment provider, and the sign-in code provider.
- **Secrets:** only in Vercel and local `.env` files, never in the repository, which is public. Each gym's engine key is stored encrypted in the database.
- **Region:** functions pinned to `bom1` in `vercel.json`, database and storage in `ap-south-1`. Member data stays in India.
- **Releases:** code changes go through pull requests and land on `main` after CI passes; `main` deploys to production. Migrations run in the deploy step with `prisma migrate deploy`.
- **To decide in W0:** the sign-in code provider. WhatsApp codes through Twilio avoid India's SMS DLT registration; plain SMS needs DLT but reaches everyone.

---

## 11. Risks and fallbacks

| Risk | Impact | Mitigation |
|---|---|---|
| Engine changes are slow because we can't reach the repository | Wave 2 can't use real tests | Stand-in engine keeps the app moving; ask pgmills for access now; fall back to their developer building from our contract and tests |
| Only one test until mid-January | The report is thin | Use wave 2 for trial-day tests in one gym; don't call it the pilot until 2 core tests are live |
| A query forgets the gym | One gym sees another's data | Gym-scoped Prisma client, no bare client in route code, tenancy tests on every pull request |
| Phone codes don't arrive (SMS rules, WhatsApp setup) | Members can't sign up | Choose the provider in W0; trainer-led sign-up stays as a fallback |
| iPhone Safari limits (home screen apps, location prompts) | Some members can't check in or install | Test on an iPhone every wave; trainer can mark a visit |
| WhatsApp approvals take weeks | Alerts and renewals late | Start the paperwork in W2; one-tap links from the trainer's phone until then |
| Payment provider not chosen by W4 | No online renewals | Owner records payments, which works from W2 |
| Results webhook lost | A test with no report | Engine retries; app re-fetches sessions left waiting for more than 10 minutes |
| Location check-in fails indoors | Real visits refused | Allow for GPS accuracy in the radius check; trainer can mark the visit |
| Scope keeps growing | Pilot slips past the January rush | Each wave ships only its exit criteria; everything else goes to the next wave |

---

## 12. Open questions

1. Who makes the engine changes: pgmills gives us access and we open pull requests, or their developer builds from our contract?
2. Written agreement with pgmills on who owns the engine code, the test catalogue and the recorded data.
3. Sign-in code provider: WhatsApp codes through Twilio, or SMS with DLT registration?
4. Staff sign-in: email and password like the engine, or phone code like members?
5. WhatsApp provider: Meta directly or a partner.
6. Payment route for WhatsApp payment links.
7. Which gym tries wave 2 in early January?
8. Does the repository stay public?

---

## 13. Requirements traceability

| BRD v0.4 | Plan section |
|---|---|
| §3 Three roles, no front desk | §2 rules 1 and 3, §6 `staff` |
| §5 Core loop, two tracks | §3.3 to 3.7, §8 |
| §6.1 New member: two doors, health screen, tests, conversion | §3.2, §3.3, §3.4 |
| §6.2 Existing member: check-in, re-test | §3.5, §3.6 |
| §6.3 Member's day, app with no download | §2 stack, §5 |
| §6.4 Member re-test request | §3.6 step 5 |
| §6.5 At risk, renewal, lapse, win-back | §3.7, §7 |
| §6.6 Trainer's list, floor check | §5, §6 `test_sessions.kind` |
| §6.7 Owner setup and dashboard | §3.1, §8 W4 |
| §6.8 Edge cases: pain, pause, trainer change, declines, capture fails, leaving | §3.5, §3.7, §3.8 |
| §7 Two clocks | §6 `members.status`, §7 nightly rules |
| §8 Product rules | §2 design rules, `config/rules.ts` |
| §9 Modules by phase | §1 scope, §8 milestones |
| §10 Navigation | §5 |
| §11 Member channel | §2 stack (member app, messaging) |
| §12 Video and consent | §2 rules 5 and 11, §4, §6 `consents` |
| §13 Messaging, payments, data in India | §2 stack, rule 9, §10 region |
| §16 Metrics | §2 rule 8 (`events`) |
| §17 Risks | §11 |
