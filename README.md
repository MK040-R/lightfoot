# Lightfoot

**A way to measure how well your body moves, not just what it weighs.**

Gyms judge fitness by weight and looks. Nobody measures how well a body moves: strength, balance, mobility. Lightfoot measures that with a phone camera, turns it into a plan, re-tests every four weeks, and uses the results to keep members coming back. The first customers are gyms in India. Later segments are wellness (physio, therapy), sports training and elder care.

This README is the source of truth for how this repository is built. If the code and this file disagree, one of them is wrong: fix it in the same pull request.

---

## 1. What this repository is, and is not

Lightfoot is split across **two repositories**. They never share code. They talk through a small API.

| | This repo (`lightfoot`) | Movement engine (separate repo) |
| --- | --- | --- |
| Owns | Everything a gym, trainer or member sees and does | Measuring movement |
| Contains | Owner, trainer and member apps; members, leads, plans, bookings, payments, check-ins, points, WhatsApp, dashboards, background jobs, the exercise plan engine | The capture page on the trainer's phone, camera checks (framing, tilt, phone height), pose detection, measurements, scores, report summary, video and skeleton storage |
| Knows | Gyms, people, money, schedules | Nothing about gyms, names, phone numbers or billing |
| Stores from the other side | Engine session ids, scores, report summary, links to video and skeleton | An anonymous member id per gym |

**Rule:** if a change needs code in both repos, it is two pull requests, one per repo, and the API contract (section 6) changes first.

---

## 2. Who uses it

There are exactly **three roles**. There is no front desk role.

| Role | Sees | Main jobs |
| --- | --- | --- |
| **Owner** | Everything in their own gym | Set up the gym, trainers, plans and rewards; watch the dashboard; act on at-risk members; sell renewals and PT |
| **Trainer** | Only members assigned to them | Run intake and tests, approve plans, run PT sessions, re-test, follow up |
| **Member** | Only themselves | Sign up, check in, follow the plan, book PT and classes, pay, see progress |

A person is identified by phone number. The same person can be a member of one gym and staff at another; their role is always per gym.

---

## 3. Product rules the code must enforce

These are decisions, not suggestions. Changing any of them needs the product owner's sign-off, recorded in section 11.

### Member journey
1. **Enquiry → trial → intake + baseline test → convert to paid.** The report is shown before payment. The workout plan is built after payment.
2. **Two tracks after conversion:**
   - **Plan track** (membership only): workout plan from the test results, full re-test every 4 weeks.
   - **PT track** (membership + PT package): trainer assigned, PT slots booked, a short check every week and a full re-test every 4 weeks.
3. **Intake asks four things:** height, weight, goal, health conditions. Goals are exactly four: weight loss; muscle building; strength and general fitness (including mobility); event prep (marathon, trek). A serious condition (for example heart trouble or recent surgery) blocks self-booked tests and flags the member to a trainer.
4. **Tests:** 2 core tests plus 1 to 2 tests chosen by goal. Phone only, no equipment, beginner friendly, each at most 30 seconds except timed and to-failure tests. The final test list comes from the biomechanist; until then tests are placeholders.

### Sign-up
5. **Two ways in:** self sign-up (QR poster, link, or WhatsApp "JOIN") or trainer-led at the desk. Self sign-up: name and phone with a one-time code, the four intake questions, consent, pick a slot or walk in, add the app to the home screen.

### At risk
6. A member is **at risk** when either is true:
   - no gym visit in the last **7 days**, or
   - their membership or trial **ends within 7 days** and is not renewed.

   These rules are **fixed in code for every gym**. Owners and trainers cannot edit them. Pain reports are **not** a risk rule. The rule is computed nightly on the server.
7. At-risk members get a nudge **and an offer** (plan upgrade, PT trial or renewal deal). Upgrading moves them to the PT track.

### Check-in and points
8. A member checks in from the app. The check-in is accepted only if the phone is within **about 150 m** of the gym. An accepted check-in earns **1 point, at most once per day**. No other conditions.
9. Rewards are set and paid for by each gym. **Points never convert to cash.**

### Video and consent
10. **Full test videos are stored**, privately, alongside skeleton data and scores. Never write "no video is saved" anywhere in the product.
11. **Sign-up shows one plain line**, no tick box: *"We record your test so your trainer can check your form. Stored privately, deleted whenever you ask."*
12. **Using videos to train our models is a separate, optional consent**, asked as a one-tap card after the member's first report: *"Help us make your next test more accurate. Let us use your test recording to improve our scoring. Your face is blurred and your name is never attached."* It can be changed any time in settings. Every stored video carries this flag; training jobs read only flagged videos.
13. **Retention:** during the pilot (about six months) keep all videos. After that, keep the latest test video per member plus videos from members who opted in. Skeleton data is kept for everyone.
14. A member can download their data and ask for it to be deleted. Deletion removes their videos in the engine too.

### Messaging
15. Each gym has **its own WhatsApp number**. WhatsApp carries short alerts with a link into the app (report ready, re-test due, booking confirmed, renewal due). Daily workout reminders are **off unless the member turns them on**. Marketing messages are paid from credits the gym buys.

### Selling
16. PT slot booking, trainer profiles, renewals and payments are in the pilot. Payments are taken **through WhatsApp**; the gateway underneath is still being chosen (section 10). Money goes to the gym, never through Lightfoot.

---

## 4. Navigation

| Owner | Trainer | Member |
| --- | --- | --- |
| Dashboard | My day | Home |
| Leads | My members | Plan |
| Members | Schedule | Book |
| Schedule | Tests | Progress |
| Sales | Messages | Me |
| Tests | | |
| Trainers | | |
| Messages | | |
| Settings | | |

Owner uses a sidebar on laptop and a bottom bar on phone: Home, Members, **+**, Schedule, More. The member app is a web app with no download: opened from a link and added to the home screen.

---

## 5. Stack

| Layer | Choice | Notes |
| --- | --- | --- |
| App | Next.js (App Router), TypeScript, Tailwind CSS | One codebase for owner, trainer and member |
| Database, auth, storage | Supabase, project `fcnaleraxyczetzxpcgy`, region **ap-south-1 (Mumbai)** | Data stays in India |
| Login | Phone number with one-time code | No passwords for members |
| Hosting | To be decided; must run in or near Mumbai | |
| Background jobs | Scheduled server jobs (nightly at-risk, re-test clock, lapse, digests, video retention) | All times in India time, UTC+05:30 |
| WhatsApp | To be decided (Meta directly or a reseller) | One number per gym |
| Payments | Through WhatsApp; gateway to be decided | |

Do not add a library without saying why in the pull request.

---

## 6. Engine API (contract between the two repos)

Three calls. The engine never receives a name or phone number.

1. **Start test** (app → engine): anonymous member id, gym key, list of tests, return address. Engine replies with a session id and a capture link.
2. **Open capture** (app opens the link on the trainer's phone): the trainer runs the tests on the engine's page, then lands back in the app.
3. **Results** (engine → app, by webhook): per test, the measurements, scores, quality notes, report summary, video link, skeleton link.

The app can also ask for a session's results again, a fresh video link, and deletion of a member's videos. Each gym has its own engine key, so one gym's data can never reach another.

---

## 7. Data model (summary)

Every table except the exercise library carries `gym_id`, and every query is scoped by it. Row Level Security is on for every table.

| Area | Tables |
| --- | --- |
| Gym and people | gyms, persons, staff (owner, trainer), members |
| Sign-up and consent | intakes, consents (type, yes or no, timestamp, wording version) |
| Selling | membership_plans, pt_packages, subscriptions, payments, offers |
| Attendance and points | visits, points_ledger, rewards, redemptions |
| Booking | trainer_slots, bookings, classes, class_bookings |
| Tests | test_sessions, test_results (engine ids, scores, video link, training opt-in) |
| Training | exercises, equipment, workout_plans, plan_versions, session_logs, pain_reports |
| Retention | retest_requests, risk_flags, follow_ups |
| Messaging | messages, templates, campaigns, credit_ledger |

Member status is one of: enquiry, trial, active, at risk, lapsed, gone, paused.

---

## 8. Build order

| Wave | Scope | Waits for |
| --- | --- | --- |
| 1. Foundation and members in | Gym setup, owner and trainer login, Excel import, members and leads, self sign-up, intake and consent, member app shell, location check-in with points | Nothing |
| 2. Sell and book | Membership plans, PT packages, trainer profiles, PT slot booking, payments and renewals, WhatsApp number and first alerts | WhatsApp and payment choices |
| 3. Test and plan | Engine API, tests screens, report, plan engine with trainer approval, member plan and progress, pain reports, re-test clock and requests | Test list from the biomechanist |
| 4. Keep them | Nightly at-risk check, offers, win-back, live dashboard, weekly digest, messages inbox and campaigns, add-ons (classes, WhatsApp QR check-in) | Waves 1 to 3 |

**Status today:** nothing built in this repository yet. A clickable prototype of most screens exists outside it and will be ported in waves 1, 3 and 4.

---

## 9. How we work in this repo

- **Branches:** `main` is always deployable. Work happens on short branches named `wave1/member-signup`, `fix/checkin-radius` and so on. Everything reaches `main` through a pull request.
- **Pull requests:** one change per PR. The description says what changed, why, and how it was tested. If it touches a rule in section 3, say which one.
- **Database changes:** only through migration files in the repo. Never edit the database by hand in the dashboard.
- **Secrets:** never in the repo, never in a PR, never in chat. Use environment variables. `.env.example` lists the names with no values.
- **Gym isolation:** every query is scoped by `gym_id` and protected by Row Level Security. A test must prove that a trainer cannot read another gym's members or an unassigned member.
- **Tests:** rules in section 3 each get a test (at-risk rule, check-in radius and once-a-day cap, consent flags, video retention).
- **Words in the product:** plain English, no jargon. "Movement test", not "assessment battery". Never "filmed"; never "no video is saved".

---

## 10. Open items

- [ ] Final test list and scoring from the biomechanist
- [ ] Written agreement on who owns the engine code and test data
- [ ] WhatsApp provider
- [ ] Payments through WhatsApp: which gateway, and each gym's verification
- [ ] Plan rules from a pilot gym: membership lengths, freeze rules, PT session counts and validity
- [ ] Consent wording and privacy notice reviewed by a lawyer
- [ ] Hosting choice

---

## 11. Decision log

| Date | Decision |
| --- | --- |
| 8 Dec 2026 | Two repositories: this app repo, and the movement engine in its own repo |
| 8 Dec 2026 | Three roles only: owner, trainer, member. No front desk |
| 8 Dec 2026 | At-risk rule fixed for every gym: no visit in 7 days, or ends within 7 days and not renewed |
| 8 Dec 2026 | Two tracks after conversion: plan only (re-test every 4 weeks) or PT (weekly check, full re-test every 4 weeks) |
| 8 Dec 2026 | Self sign-up by QR, link or WhatsApp; trainer-led sign-up stays |
| 8 Dec 2026 | Full test videos stored; one plain line at sign-up; training use is a separate opt-in after the first report |
| 8 Dec 2026 | Check-in within about 150 m earns 1 point a day; gyms set and fund rewards |
| 8 Dec 2026 | PT booking, trainer profiles, renewals and payments in the pilot; payments through WhatsApp |
| 8 Dec 2026 | Database in Supabase, Mumbai region |
