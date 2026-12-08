# Lightfoot

**A way to measure how well your body moves, not just what it weighs.**

## Why we are building this

Today fitness is judged by weight and looks. Nobody measures how well your body actually moves: your strength, your balance, your mobility.

A new gym member gets weighed, maybe gets a body composition scan, and is handed a generic plan. The member doesn't know where they stand. The trainer starts from guesswork. Three months later there is nothing concrete to show for the effort, and members who can't see progress quietly stop coming.

Lightfoot measures movement properly, using nothing more than a phone camera. Anyone, from a gym member to a patient to an athlete to an older adult, can learn where their body stands, what to work on, and see it improve.

## What we are building

A tool for gyms that turns one short movement test into a member who stays.

```mermaid
flowchart LR
  A([Enquiry]) --> B[Trial + intake + movement test]
  B --> C[Report shown on the spot]
  C --> D{Joins?}
  D -->|Membership| E[Workout plan from the test]
  D -->|Membership + PT| F[Trainer assigned, PT booked]
  E --> G[Train + check in]
  F --> G
  G --> H[Re-test every 4 weeks]
  H -->|progress shown, plan updated| G
  G -->|no visit for 7 days, or membership ending| I[Nudge + offer]
  I -->|renews or upgrades| G
  I -->|leaves| J[Win-back]
```

1. **Test.** On their trial day, a member answers four questions (height, weight, goal, health) and does a few short movement tests filmed on a phone.
2. **Convert.** They see a clear report right away: what they're good at and what to work on. That report is the reason to join.
3. **Train.** Members get a plan built from their own results and the gym's equipment. Those who buy personal training get a trainer and book sessions in the app.
4. **Re-test.** Every four weeks they test again and see what changed. That moment is the proof that the gym is working for them.
5. **Renew.** Lightfoot spots members who are drifting away (no visit in a week, or a membership about to end) and helps the gym win them back with the right nudge or offer.

## Who it is for

**Gyms in India come first.** The gym owner pays. Trainers use it every day. Members use it for free.

| | What they get |
| --- | --- |
| **Gym owner** | More trial visitors who join, more personal training sold, fewer members who disappear, and one dashboard to see it all |
| **Trainer** | A measured starting point for every member, a ready plan to adjust, and one daily list of who needs attention |
| **Member** | Knowing where their body stands, a plan they can follow, and proof every month that they're improving |

Later, the same measurement serves wellness (physiotherapy, therapy), sports training, and elder care.

## How the product is split

Lightfoot lives in **two repositories** that talk through a small API.

- **This repository** is the app: everything owners, trainers and members see and do. That covers members, sign-up, plans, bookings, payments, check-ins, WhatsApp messages and dashboards.
- **The movement engine** is a separate repository. It runs the camera test, measures the movement and returns scores. It knows nothing about gyms, names or payments.

## Where things are explained

| Document | What it covers |
| --- | --- |
| [Business requirements (BRD)](docs/BRD.md) | The problem, every user journey, the rules the product follows, risks and how we measure success |
| [Implementation plan](docs/IMPLEMENTATION_PLAN.md) | How we build it: stack, architecture and design rules, key flows, data model, milestones, testing, deployment and risks |

## Status

Early build. The product is designed and a clickable prototype exists; this repository is being set up for the pilot with a small group of gyms in India.

| Part | State |
| --- | --- |
| Product design and user flows | Done |
| Movement engine | Works for one test (overhead squat); being opened up for the app to call |
| Movement tests | 10 to 15 more being defined with a biomechanist, from 15 December |
| This app | Wave 1 starting |

We build in the order of the loop, and each wave ends with something a gym can use:

1. **Foundation and sign-up:** gym setup, logins, member import, leads, self sign-up, intake and consent
2. **Test and convert:** the engine connected with the squat, the report, converting to a membership or PT
3. **Train and re-test:** plans, booking, pain reports, re-tests; new tests added as they arrive
4. **Renew and keep:** payments, renewals, check-in points, at-risk offers, win-back, the live dashboard

## Tech stack

The same stack as the movement engine, so code and people move between the two:

- Next.js (App Router) and TypeScript, Tailwind CSS and shadcn/ui: one app for owners, trainers and members
- Vercel, with functions in Mumbai
- Supabase for sign-in, file storage and the Postgres database, hosted in Mumbai so data stays in India
- Prisma for every database read and write, from server code only; Prisma Migrate owns the schema
- WhatsApp for alerts and payments, with one number per gym
- Vitest and Playwright for tests

Details and the reasons are in the [implementation plan](docs/IMPLEMENTATION_PLAN.md). How to run it, and the rules every feature follows, are in [docs/SETUP.md](docs/SETUP.md).
