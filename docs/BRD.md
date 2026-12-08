# Lightfoot: Business Requirements

Version 0.4, 8 December 2026. Replaces v0.3 (3 December). How it is built is in [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md).

**What changed since v0.3.** The product is now called Lightfoot. The core loop has two tracks after conversion (plan, or personal training). Booking, trainer profiles, renewals and online payment moved into the pilot. Members can sign themselves up. Check-ins earn points and are the attendance source. At-risk is two fixed rules, and at-risk members get an offer, not just a reminder. Full test videos are recorded and stored. There is no front desk role. Members use an app that needs no download, and WhatsApp carries only alerts. Direct PT attribution is dropped. The re-test cadence is 4 weeks everywhere. Every user journey is now in this document.

---

## 1. The problem

Today fitness is judged by weight and looks. Nobody measures how well a body actually moves: its strength, balance and mobility.

Most Indian gyms onboard a new member with a weighing scale, perhaps a body composition machine, and the trainer's eye. So the member doesn't know where they stand, the trainer starts from guesswork, and three months later the gym has nothing concrete to show for the member's effort. Members who can't see progress drift away. Members who don't trust the trainer's read don't buy personal training.

What exists today is a working proof of concept. It films an overhead squat on a phone and measures 10 joint angles, and it does that well. On its own, though, it's a clever demo with a PDF attached. Nobody pays a yearly fee for that. This document describes what has to sit around it to make it a product.

## 2. What we are building

**Lightfoot: a way to measure how well your body moves, not just what it weighs.**

For gyms, that means one short movement test on a phone that turns a trial visitor into a member, gives every member a plan built from their own results, proves progress every four weeks, and warns the gym before a member quietly disappears.

The longer vision: anyone, from a gym member to a patient to an athlete to an older adult, knows where their body stands, what to work on, and sees it improve.

## 3. Who it's for

**The gym owner pays.** They want more trial visitors converting to paid members, more PT sales, and fewer members disappearing in month three.

**The trainer uses it every day.** They run tests, approve plans and keep track of their members. If trainers find it slow or fiddly, the product dies, no matter how much the owner likes the pitch.

**The member uses it free.** They get a clear picture of their fitness, a plan they can follow, a way to book and pay, and proof that they're improving.

There are only these three roles. There is no front desk role: the owner and trainers do what a front desk would.

**Later segments**, served by the same measurement: wellness (physiotherapy, therapy), sports training institutes and athletes, and elder care. Dance, Pilates and yoga studios fit the fitness segment.

## 4. Route chosen, and why

We considered three directions.

1. **A consumer app.** It needs serious consumer marketing spend, and it competes with free YouTube videos and ChatGPT workout plans.
2. **A full gym ERP**, covering billing, finance, appointments and more. Indian gyms mostly run manually even though plenty of tools exist. Competing there wastes our effort.
3. **Strength and resistance testing.** A feature direction, not a business model, so it's folded in as a later phase.

**Chosen: a tool for gyms first, consumer possibly later.** In v1 a member gets in only through a gym that pays. That keeps the gym in control of the relationship, which is what they pay for. We sell memberships and PT inside the loop (plans, packages, renewals, payments), because conversion and renewal are the moments that make the gym money. We do not build accounting, payroll or inventory.

## 5. The core loop: test, convert, train, re-test, renew

Every journey in this document hangs off this loop.

```mermaid
flowchart TD
  A(["Enquiry"]):::m --> B["Trial + intake + baseline test"]:::t --> R["Report shown on the spot"]:::s --> C{"Converts to paid?"}:::d
  C -->|"not yet"| X["Trial follow-up"]:::w
  X --> C
  C -->|"membership"| P1
  C -->|"membership + PT"| Q1
  subgraph PLAN["Plan track"]
    P1["Picks a membership plan"]:::m --> P2["Workout plan from test results"]:::s --> S1["Sessions + check-ins"]:::m --> T1["Re-test every 4 weeks"]:::t
    T1 -->|"plan updated"| P2
  end
  subgraph PT["PT track"]
    Q1["PT package + trainer assigned"]:::o --> Q2["Trainer builds plan, books slots"]:::t --> S2["PT sessions + check-ins"]:::m --> T2["Quick check weekly, full re-test every 4 weeks"]:::t
    T2 -->|"plan updated"| Q2
  end
  PLAN -->|"no visit 7 d, or ends within 7 d"| G{"At risk"}:::d
  PT -->|"no visit 7 d, or ends within 7 d"| G
  G --> H["Nudge + offer: plan upgrade, PT trial, renewal deal"]:::w --> I{"Outcome"}:::d
  I -->|"renews"| K(["Back on their track"]):::s
  I -->|"upgrades to PT"| Q1
  I -->|"no"| J["Lapsed: win-back"]:::w
  J -->|"returns"| L(["Fresh baseline test, then convert again"]):::t
  classDef m fill:#ffe3ee,stroke:#ff2e7e,color:#06222e
  classDef t fill:#06222e,stroke:#06222e,color:#fff
  classDef s fill:#fff,stroke:#06222e,color:#06222e
  classDef o fill:#cfeaf3,stroke:#0b6e8a,color:#06222e
  classDef w fill:#dcf8e6,stroke:#1a9e55,color:#06222e
  classDef d fill:#fff4c2,stroke:#b08900,color:#06222e
```

Colours in every diagram: pink is the member, dark is the trainer, blue is the owner, green is WhatsApp, yellow is a decision, white is the system.

1. **Test.** On the trial day, the member answers four questions and a trainer runs a few short movement tests on a phone.
2. **Convert.** The report appears on the spot: strengths first, then at most three things to work on. The report is the reason to join. The plan comes after payment: the report sells, the plan is what they pay for.
3. **Train.** Two tracks. *Plan track:* a membership and a workout plan drafted from the results, the goal, health conditions and the gym's equipment, approved by a trainer. *PT track:* a PT package, a trainer the member picks from profiles, and booked sessions.
4. **Re-test.** Every four weeks for everyone. PT members also get a two-minute quick check every week. Each re-test shows what changed and updates the plan.
5. **Renew.** Two fixed rules flag members who are drifting. They get a nudge plus an offer (a plan upgrade, a PT trial, a renewal deal). Members who still leave go into a win-back sequence.

## 6. User journeys

### 6.1 New member: enquiry to first re-test

There are two doors in. **Trainer-led:** the owner or a trainer creates a lead (name, phone, source, in under 20 seconds) and the trainer does intake on the trial day. **Self sign-up:** the member scans the gym's QR code, opens a link, or sends "JOIN" on the gym's WhatsApp, then enters name and phone (with a one-time code), answers the four questions, sees the consent line and books a test slot or walks in. The app offers "Add to home screen".

Either way, **a trainer films the tests**, on the trial day, because the report is the conversion tool.

```mermaid
flowchart TD
  A(["Enquiry: walk-in, call, Instagram, WhatsApp"]):::m
  A -->|"name + phone + source, under 20 s"| B["Lead created"]:::o
  B --> C{"Next step?"}:::d
  C -->|"no reply"| C1["Follow-up nudges day 1, 3, 7"]:::w
  C1 --> C
  C1 -->|"silent by day 14"| C2(["Lead closed, source kept for funnel"]):::s
  C -->|"books trial"| D["Trial day: check-in logged"]:::m
  C -->|"joins directly"| E
  A -->|"scans gym QR or link"| SS["Self sign-up: name, phone, one-time code"]:::m
  SS --> SS1["Member fills intake + health screen, sees consent line"]:::m
  SS1 --> SS2["Books a test slot or walks in"]:::m
  SS2 --> SS3["Trainer checks answers in 1 minute"]:::t
  SS3 --> G
  D --> E["Trainer-led: consent on trainer's phone"]:::t
  E --> F["Intake: height, weight, goal, health conditions"]:::t
  F --> G{"Health screen"}:::d
  G -->|"red"| G1["Tests paused: needs medical clearance"]:::s
  G1 -->|"clearance noted"| H
  G -->|"amber"| G2["Restricted tests flagged"]:::s
  G2 --> H
  G -->|"green"| H["Baseline: 2 core + 1-2 goal tests, recorded on a phone"]:::t
  H --> I{"Capture OK?"}:::d
  I -->|"framing, light, tilt"| H
  I -->|"yes"| J["Scored; video stored privately for playback"]:::s
  J --> K["Report: strengths first, max 3 focus areas"]:::s
  K --> N["Report in the app + WhatsApp alert"]:::w
  N --> P{"Converts to paid?"}:::d
  P -->|"not yet"| R["Trial follow-up: trainer one-tap message"]:::t
  R --> P
  R -->|"trial over, no payment"| R2(["Lost trial: win-back list"]):::s
  P -->|"membership"| M1["Picks membership plan, pays in app or cash"]:::m
  M1 --> M2["Workout plan drafted from results + goal + gym equipment"]:::s
  M2 --> M3["Trainer approves"]:::t
  M3 --> M4(["Plan track: re-test every 4 weeks"]):::s
  P -->|"membership + PT"| Q1["Picks PT package + trainer from profiles, pays"]:::m
  Q1 --> Q2["Books first PT slots in app"]:::m
  Q2 --> Q3["Trainer builds plan from results"]:::t
  Q3 --> Q4(["PT track: quick check weekly, full re-test every 4 weeks"]):::t
  M4 & Q4 --> S["Sessions: ticks exercises done, taps This hurt if needed"]:::m
  S --> T["Day 14: how is it going nudge"]:::w
  classDef m fill:#ffe3ee,stroke:#ff2e7e,color:#06222e
  classDef t fill:#06222e,stroke:#06222e,color:#fff
  classDef s fill:#fff,stroke:#06222e,color:#06222e
  classDef o fill:#cfeaf3,stroke:#0b6e8a,color:#06222e
  classDef w fill:#dcf8e6,stroke:#1a9e55,color:#06222e
  classDef d fill:#fff4c2,stroke:#b08900,color:#06222e
```

**Intake** is four questions: height, weight, goal, and health conditions (chronic disease, recent surgery, injury). **Goals** are four: weight loss; muscle building; strength and general fitness, including mobility; event preparation such as a marathon or trek.

**Tests**: 2 core tests plus 1 or 2 picked by goal. Phone only, beginner friendly, ideally no equipment so they also work at home. Each test is 30 seconds or less, except timed and to-failure tests. Three kinds: range of motion (angles), reps in a fixed time, and reps or hold time to failure. The biomechanist delivers the final test list, methods and reference values by 15 December 2026.

**Target:** from starting the tests to a report in hand in under 10 minutes.

### 6.2 Existing member: visit, train, re-test

Check-in is the attendance source that the at-risk rule depends on. The member taps Check in in the app. It is accepted only within about 150 m of the gym, and it earns 1 point, once a day. There are no other conditions. The gym chooses and funds the rewards; points are never cash.

```mermaid
flowchart TD
  A(["Member arrives"]):::m --> B{"Check-in method"}:::d
  B -->|"member app"| B0["Taps Check in"]:::m
  B0 --> B0a{"Phone within 150 m of the gym?"}:::d
  B0a -->|"no"| B0b(["Refused: check in at the gym"]):::s
  B0a -->|"yes"| B0c["+1 point, once a day"]:::s
  B -->|"add-on: no app"| B1["Scans QR, WhatsApp sends IN"]:::w
  B -->|"add-on: connector"| B2["Gym's biometric device"]:::x
  B -->|"fallback"| B3["Trainer marks the session"]:::t
  B0c & B1 & B2 & B3 --> C["Visit logged, 7-day clock reset"]:::s
  C --> D["Follows plan in the app"]:::m
  D --> E{"Pain?"}:::d
  E -->|"yes"| E1["Pain report, see edge cases"]:::s
  E -->|"no"| F["Session marked done"]:::m
  F --> G{"Re-test clock"}:::d
  G -->|"not due"| A
  G -->|"due within 7 d"| H["Re-tests due list + WhatsApp invite"]:::w
  H --> I["Spotted on floor: 2-minute re-test, no appointment"]:::t
  I --> J["Before and after card, attendance shown beside it"]:::s
  J --> K{"Improved?"}:::d
  K -->|"yes"| K1["Progress card on WhatsApp"]:::w
  K -->|"flat"| K2["Plan adjusted, reason logged"]:::t
  K1 & K2 --> L["Plan version +1, clock reset to 4 weeks"]:::s
  L --> A
  classDef m fill:#ffe3ee,stroke:#ff2e7e,color:#06222e
  classDef t fill:#06222e,stroke:#06222e,color:#fff
  classDef s fill:#fff,stroke:#06222e,color:#06222e
  classDef w fill:#dcf8e6,stroke:#1a9e55,color:#06222e
  classDef d fill:#fff4c2,stroke:#b08900,color:#06222e
  classDef x fill:#f1f1f1,stroke:#999,color:#555,stroke-dasharray:4 3
```

A flat result never blames the trainer alone: attendance sits next to progress.

### 6.3 A member's day in the app

The member app is a website built to work like an app. The member opens a link, taps Add to home screen once, and has an icon on their phone. No Play Store, no App Store. Everything lives there. WhatsApp carries only short alerts the member chose, each with a link back into the app.

```mermaid
flowchart LR
  A(["Opens app from home screen"]):::m
  W(["Optional reminder, only if switched on"]):::w -.-> A
  A --> T{"Training today?"}:::d
  T -->|"at the gym"| B["Check in: location verified, +1 point"]:::m
  B --> C["Gym workout: exercises, sets, reps"]:::m
  T -->|"at home"| H["Home version: no-equipment swaps"]:::s
  H --> C2["Home workout"]:::m
  T -->|"rest day"| R(["Nothing asked of them"]):::s
  C & C2 --> D{"Each exercise"}:::d
  D -->|"done"| E["Ticked, trainer sees it"]:::s
  D -->|"This hurt"| F["Pain report to trainer"]:::t
  A --> G["Book a PT slot or class"]:::m
  A --> P["Renew or upgrade to PT"]:::m
  A --> I["Progress + request re-test"]:::m
  classDef m fill:#ffe3ee,stroke:#ff2e7e,color:#06222e
  classDef t fill:#06222e,stroke:#06222e,color:#fff
  classDef s fill:#fff,stroke:#06222e,color:#06222e
  classDef w fill:#dcf8e6,stroke:#1a9e55,color:#06222e
  classDef d fill:#fff4c2,stroke:#b08900,color:#06222e
```

The daily WhatsApp workout reminder is off unless the member turns it on. Home workouts are logged for the trainer, but only a gym check-in counts as a visit for the at-risk rule.

### 6.4 Member asks for a re-test

Free in v1, but gated so it doesn't become a daily vanity check.

```mermaid
flowchart TD
  A(["Member wants a re-test"]):::m
  A -->|"button in the app"| B
  A -->|"WhatsApp reply RETEST"| B
  B{"Last test under 14 days ago?"}:::d
  B -->|"yes"| C["Auto reply: too soon to see change, next due date shown"]:::w
  C --> C1{"Trainer overrides? e.g. after injury"}:::d
  C1 -->|"no"| Z(["Closed"]):::s
  C1 -->|"yes"| D
  B -->|"no"| D["Lands in assigned trainer's list"]:::t
  D -->|"no action in 72 h"| D1["Escalates to owner's actions"]:::o
  D1 --> D
  D --> E{"Goal changed?"}:::d
  E -->|"yes"| E1["Trainer updates goal in intake"]:::t
  E1 --> E2["Core tests compared, new goal tests start a new baseline"]:::s
  E2 --> F
  E -->|"no"| F["Next visit: same tests re-run"]:::t
  F --> G["Before and after card + updated plan"]:::s
  G --> H(["Clock reset: next due 4 weeks from today"]):::s
  classDef m fill:#ffe3ee,stroke:#ff2e7e,color:#06222e
  classDef t fill:#06222e,stroke:#06222e,color:#fff
  classDef s fill:#fff,stroke:#06222e,color:#06222e
  classDef o fill:#cfeaf3,stroke:#0b6e8a,color:#06222e
  classDef w fill:#dcf8e6,stroke:#1a9e55,color:#06222e
  classDef d fill:#fff4c2,stroke:#b08900,color:#06222e
```

### 6.5 At risk, renewal, lapse and win-back

Two rules run every night on the server, the same for every gym. Nobody, owner or trainer, can edit them. A member is **at risk** when:

1. they haven't visited in 7 days, or
2. their membership or trial ends within 7 days and isn't renewed.

Pain reports are not a risk rule.

```mermaid
flowchart TD
  subgraph Rules["Nightly, fixed for every gym"]
    R1{"No visit in 7 days?"}:::d
    R2{"Membership or trial ends within 7 days, not renewed?"}:::d
  end
  R1 -->|"yes"| A["At risk"]:::o
  R2 -->|"yes"| A
  A --> B["Trainer list + owner dashboard"]:::s
  B --> C["One-tap WhatsApp with latest progress card + offer"]:::w
  C --> D{"Outcome"}:::d
  D -->|"visits"| E(["Back to active"]):::s
  D -->|"renews or upgrades"| F["Paid in app, or cash marked by owner"]:::o
  F --> E
  D -->|"end date passes"| G["Lapsed: plan and check-in off, reports kept, re-test clock paused"]:::s
  G --> H["Win-back day 3, 14, 30, from marketing credits"]:::w
  H -->|"returns"| I{"Away over 8 weeks?"}:::d
  I -->|"yes"| J["New baseline"]:::t
  I -->|"no"| E
  J --> E
  H -->|"silent after day 30"| K(["Gone: keeps reports, erased on request"]):::s
  classDef t fill:#06222e,stroke:#06222e,color:#fff
  classDef s fill:#fff,stroke:#06222e,color:#06222e
  classDef o fill:#cfeaf3,stroke:#0b6e8a,color:#06222e
  classDef w fill:#dcf8e6,stroke:#1a9e55,color:#06222e
  classDef d fill:#fff4c2,stroke:#b08900,color:#06222e
```

The offer is the point: a plan upgrade, a PT trial or a renewal deal, not just a reminder. An upgrade moves the member from the plan track to the PT track. Renewal reminders are WhatsApp utility messages (about ₹0.145 each). Win-back messages are marketing messages (about ₹1.09 each), so the gym buys them as credits.

### 6.6 Trainer: one list a day

Trainers see only their assigned members. Everything lands in one list so they never hunt.

```mermaid
flowchart TD
  A(["Opens app: My day"]):::t --> B["Today list, assigned members only"]:::s
  B --> C{"Item type"}:::d
  C -->|"pain report"| P["Review, call, swap exercise"]:::t
  C -->|"new member"| N["Onboarding: intake, tests, plan"]:::t
  C -->|"re-test due"| R["Re-test when member is in"]:::t
  C -->|"at risk"| K["One-tap WhatsApp"]:::w
  C -->|"re-test request"| Q["Re-test now or next visit"]:::t
  C -->|"draft plan"| V["Edit and approve"]:::t
  P & N & R & K & Q & V --> D["Cleared from list"]:::s
  B --> F["Quiet moment: floor check, 1 test under 60 s, non-PT member"]:::t
  F --> F1["Result card to member"]:::m
  F1 --> F2{"Interested in PT?"}:::d
  F2 -->|"yes"| F3["Full baseline + PT conversation"]:::t
  F2 -->|"no"| F4["Logged, offer again next month"]:::s
  D --> W(["Week end: own checks count, no improvement leaderboard"]):::o
  classDef m fill:#ffe3ee,stroke:#ff2e7e,color:#06222e
  classDef t fill:#06222e,stroke:#06222e,color:#fff
  classDef s fill:#fff,stroke:#06222e,color:#06222e
  classDef o fill:#cfeaf3,stroke:#0b6e8a,color:#06222e
  classDef w fill:#dcf8e6,stroke:#1a9e55,color:#06222e
  classDef d fill:#fff4c2,stroke:#b08900,color:#06222e
```

The **floor check** is the trainer's PT lead source: one test, under 60 seconds, on a member who doesn't have PT, during a quiet moment.

### 6.7 Owner: set up once, then the dashboard

Setup happens on a call with us.

```mermaid
flowchart LR
  S1(["Setup call"]):::o --> S2["Gym profile + hours"]:::o --> S3["Add trainers"]:::o --> S4["Equipment checklist"]:::o --> S5["Excel import of members"]:::o --> S6["Connect the gym's WhatsApp number"]:::w --> S7["Plans, PT packages, add-ons"]:::o --> S8(["Live"]):::s
  classDef s fill:#fff,stroke:#06222e,color:#06222e
  classDef o fill:#cfeaf3,stroke:#0b6e8a,color:#06222e
  classDef w fill:#dcf8e6,stroke:#1a9e55,color:#06222e
```

After that, the owner lives in the dashboard: headline numbers against the last period, widgets they can add, remove and reorder (funnel, lead sources, renewals due, at risk, re-tests due, trainer activity and more), and up to five actions for today (message at-risk members, nudge a quiet trainer, reassign members, handle an escalated re-test request). A weekly WhatsApp digest shows checks per trainer, and a monthly summary follows.

### 6.8 Edge cases

**Pain report.** The member taps "This hurt" on an exercise and gives the body area and a score from 0 to 10. The thresholds below are placeholders for the biomechanist to set.

```mermaid
flowchart TD
  A(["Taps This hurt: body area + score 0-10"]):::m --> B{"Chest pain, dizziness or numbness?"}:::d
  B -->|"yes"| B1["Stop, see a doctor; trainer and owner alerted now"]:::w
  B1 --> B2["Plan paused until clearance"]:::s
  B -->|"no"| C{"Score"}:::d
  C -->|"7-10"| C1["Exercises loading that area removed, trainer alert today"]:::s
  C -->|"1-6"| C2["Trainer alert within 24 h, swap suggested"]:::s
  C1 & C2 --> D{"Same area twice in 14 days?"}:::d
  D -->|"yes"| D1["Region paused, refer to physio"]:::t
  D -->|"no"| E(["Continue, outcome noted"]):::s
  classDef m fill:#ffe3ee,stroke:#ff2e7e,color:#06222e
  classDef t fill:#06222e,stroke:#06222e,color:#fff
  classDef s fill:#fff,stroke:#06222e,color:#06222e
  classDef w fill:#dcf8e6,stroke:#1a9e55,color:#06222e
  classDef d fill:#fff4c2,stroke:#b08900,color:#06222e
```

**Membership ends or is paused.** Seven days before the end date the member shows as at risk and in renewals due, and gets a WhatsApp reminder with their progress card. If not renewed by the end date, they lapse: plan and check-in switch off, reports are kept, the re-test clock pauses, and win-back starts. For travel or injury, the owner can pause a membership, which freezes both clocks and the risk rules until the resume date.

**Trainer change.** If a trainer leaves, the owner deactivates them and access is cut at once; their members wait in the owner's actions until reassigned. If a member asks for a change, or the owner rebalances, the owner reassigns one member or many. The new trainer sees the full history (reports, plan versions, pain reports, notes), the member gets a WhatsApp introduction, and the re-test clock is unchanged. The new trainer may run a fresh baseline.

**Member declines the tests.** The reason is logged and tracked by gender. They get a starter plan for their goal with no measurements, and the tests are offered again in week 2.

**Capture fails twice.** The trainer either records anyway (the result carries a quality note) or skips the test (the report marks it missing).

**Member leaves the gym.** They keep their reports as a PDF download. If they ask for erasure, their data is erased and an audit entry is kept. Otherwise the gym keeps the record under the retention policy.

## 7. Two clocks per member

Membership status drives at-risk and renewal. The assessment clock drives re-tests. They run independently.

```mermaid
stateDiagram-v2
  direction LR
  state "At risk" as AtRisk
  [*] --> Enquiry
  Enquiry --> Trial: books trial
  Enquiry --> Active: joins directly
  Enquiry --> Closed: no reply 14 d
  Trial --> Active: pays
  Trial --> AtRisk: trial ends within 7 d
  Active --> AtRisk: no visit 7 d, or ends within 7 d unrenewed
  AtRisk --> Active: visits or renews
  AtRisk --> Lapsed: end date passes
  Lapsed --> Active: win-back works
  Lapsed --> Gone: no reply 30 d
  Active --> Paused: owner pauses
  Paused --> Active: resumes
```

```mermaid
stateDiagram-v2
  direction LR
  state "No baseline" as NoBaseline
  state "On track" as OnTrack
  state "Due soon" as DueSoon
  [*] --> NoBaseline
  NoBaseline --> OnTrack: baseline done
  NoBaseline --> Declined: member says no
  Declined --> NoBaseline: re-offer week 2
  OnTrack --> DueSoon: 7 d before due
  DueSoon --> Due: 4 weeks reached
  Due --> Overdue: 7 d late
  DueSoon --> OnTrack: re-test done
  Due --> OnTrack: re-test done
  Overdue --> OnTrack: re-test done
  OnTrack --> OnTrack: requested re-test
```

## 8. Rules the product follows

These are decided. Changing one needs a conscious decision, recorded in the decision log.

1. **Three roles only:** owner, trainer, member. No front desk.
2. **Trainers see only their assigned members.** Owners see everything in their gym. No gym ever sees another gym's data.
3. **A trainer runs the tests.** Self sign-up is allowed; self-recorded tests wait until capture is proven in the field.
4. **Test on the trial day, plan after payment.** The report sells; the plan is what the member pays for.
5. **Reports are strengths first,** with at most three focus areas, worded as things to unlock. No prices or PT pitches on the report. The day-one number is a baseline to beat, not a grade.
6. **Verdicts come from rules the biomechanist writes and signs,** not from an AI model.
7. **The trainer approves every plan** before the member sees it.
8. **Re-test every 4 weeks** for everyone; PT members also get a weekly quick check.
9. **At-risk is two fixed rules** (no visit in 7 days; membership or trial ends within 7 days unrenewed). Not editable by gyms.
10. **Check-in is a location check** within about 150 m, worth 1 point a day, with no other conditions. Rewards are set and funded by the gym, never cash.
11. **Full test videos are recorded and stored privately,** with skeleton points and scores. See section 12.
12. **Members use an app that needs no download.** WhatsApp carries only short alerts the member chose, each linking back into the app.
13. **Each gym has its own WhatsApp number.**
14. **No direct PT attribution.** Trainers don't tap where a sale came from. We show before and after numbers for conversions and PT sales instead.
15. **Member data stays in India** and members can download or erase it at any time.

## 9. Modules by phase

**Pilot** means built for the first 10 gyms. **Add-on** is built but switched on per gym. **Phase 2** and **Later** come after the pilot.

| Group | Module | What it does | Who uses it | Phase |
| --- | --- | --- | --- | --- |
| Foundation | Gyms, roles, access | Trainer sees only assigned members | Owner | Pilot |
| | Equipment list | Feeds the plan engine | Owner | Pilot |
| | Consent and data rights | Consent, data download, erasure | Owner, member | Pilot |
| Get members in | Leads and trials | Name, phone, source, trial dates, follow-ups | Owner, trainer | Pilot |
| | Fast entry + Excel import | A member in under 20 seconds | Owner, trainer | Pilot |
| | Self sign-up | QR, link or WhatsApp "JOIN"; member fills details and intake | Member | Pilot |
| Measure | Intake + health screen | Height, weight, goal, conditions | Trainer | Pilot |
| | Phone assessment | 2 core + 1-2 goal tests, video kept privately | Trainer | Pilot |
| | Floor check | 1 test under 60 seconds, a PT lead | Trainer | Pilot |
| | Report | Strengths first, max 3 focus areas | Trainer, member | Pilot |
| | Strength tests with gym equipment | | Trainer | Phase 2 |
| Prescribe | Exercise library | 55 exercises, draft | Trainer | Pilot |
| | Plan engine + trainer review | From findings, goal, health flags, equipment | Trainer | Pilot |
| | Plan versions | A new version after each re-test | Trainer, member | Pilot |
| Keep them | Session log + pain reports | Member ticks exercises or taps "This hurt" | Member, trainer | Pilot |
| | Re-test clock + due lists | Every 4 weeks; weekly quick check for PT | Trainer | Pilot |
| | Member re-test request | 14-day gate, trainer queue | Member, trainer | Pilot |
| | Check-in and points | 1 point a day, location verified, gym-funded rewards | Member, owner | Pilot |
| | At-risk rules | 2 fixed rules, nightly | Owner, trainer | Pilot |
| | At-risk offers | Plan upgrade, PT trial, renewal deal | Owner, trainer | Pilot |
| | Win-back sequences | Day 3, 14, 30 after lapse | Owner | Phase 2 |
| | Predictive risk model | Once there is enough history | Owner | Later |
| Sell and book | Membership plans | Gym sets plans and prices | Owner | Pilot |
| | PT packages | Sold at conversion and as upgrades | Owner, trainer | Pilot |
| | Trainer profiles | Photo, speciality, PT prices, free slots | Member, owner | Pilot |
| | PT slot booking | Member books sessions with a trainer | Member, trainer | Pilot |
| | Renewals + online payment | Pay in the app, or owner marks cash | Member, owner | Pilot |
| Talk | WhatsApp alerts | Report ready, re-test due, renewal, booking confirmed | Member | Pilot |
| | One-tap trainer messages | Pre-filled WhatsApp messages | Trainer | Pilot |
| | Marketing credits + campaigns | Prepaid by the gym | Owner | Add-on |
| See | Owner dashboard | Customisable widgets, comparisons, actions for today | Owner | Pilot |
| | Weekly digest + monthly summary | On WhatsApp | Owner | Pilot |
| | Trainer "My day" | One list a day | Trainer | Pilot |
| | Member app | Check-in, plan, booking, payment, reports, progress | Member | Pilot |
| Add-ons and later | WhatsApp QR check-in | For members who skip the app | Member, owner | Add-on |
| | Classes + class booking | Schedule, booking, attendance | Owner, member | Add-on |
| | Product sales tracking | Supplements, merchandise | Owner | Add-on |
| | Biometric and billing connectors | Devices the gym already owns, case by case | Owner | Add-on |
| | Native app in the stores | Decide once members use the web app | Member | Later |

## 10. Navigation by role

| Owner | Trainer | Member |
| --- | --- | --- |
| **Dashboard**: widgets, comparisons, actions for today | **My day**: new members, re-tests, pain reports, at risk, plans to approve | **Home**: check in for a point, today's workout, next booking, points |
| **Leads**: enquiries, trials, follow-ups, sources, funnel | **My members**: profiles, plans, notes, one-tap WhatsApp | **Plan**: today's workout, gym or home version, tick done, This hurt |
| **Members**: filters for at risk, renewal due, PT; full profile | **Schedule**: own PT slots and classes, availability | **Book**: PT slots, classes, trainer profiles |
| **Schedule**: PT slots and classes per trainer, bookings | **Tests**: start a test, history, requests | **Progress**: reports, before and after, request a re-test |
| **Sales**: plans, PT packages, payments, renewals due, offers | **Messages**: member chats on the gym number | **Me**: membership, renew and pay, rewards, alerts, data download and delete |
| **Tests**: every test, re-tests due, requests | | |
| **Trainers**: profiles, members, activity, sessions delivered | | |
| **Messages**: WhatsApp inbox, templates, campaigns, credits | | |
| **Settings**: gym, equipment, add-ons, rewards, payments, WhatsApp number, staff, privacy | | |

The owner uses a sidebar on a laptop and a bottom bar on a phone (Home, Members, +, Schedule, More). The trainer side is phone first.

## 11. The member channel: an app with no download, plus WhatsApp alerts

| Option | Cost | Verdict |
| --- | --- | --- |
| WhatsApp only | About ₹0.60 or more per member a month, rising with every message | No booking, payment or progress view |
| **App with no download + WhatsApp alerts** | About ₹0.60 a month in alerts; using the app costs nothing | **Chosen.** Opens from a link, lives on the home screen |
| Store app | Developer fees plus a review per release | Installing is where members drop off. Revisit after the pilot |

WhatsApp alerts in the pilot: your report is ready, your re-test is due, booking confirmed, membership ends in 7 days, and the optional daily workout reminder (off by default). Each is one line and a link into the app.

## 12. Video and consent

The full test video is recorded and stored privately, together with the skeleton points and scores. Trainers use the video for playback and form checks; we use it to check accuracy with the biomechanist and, with the member's opt-in, to train our models.

**What the member sees at sign-up**, under the test button, with no tick box:

> We record your test so your trainer can check your form. Stored privately, deleted whenever you ask.

The trainer-led route confirms consent on the trainer's phone. Data and health consent is separate from the test line.

**After the first report**, a one-tap card asks: "Help us make your next test more accurate?" Faces are blurred and names are never attached. The member can change this at any time under Me.

**Storage:**

- Skeleton points and scores: kept for everyone, always.
- Pilot (about 6 months): all videos kept, for accuracy work with the biomechanist.
- After the scoring is validated: the latest test video per member is kept for playback and older ones are deleted automatically. Videos from members who opted in are kept, with faces blurred, for training.

Copy calls it a "movement test" and avoids "filmed", but it always says plainly that the test is recorded and stored. We never write that videos aren't saved.

## 13. Messaging, payments and data

**WhatsApp.** The WhatsApp Business API, with one number per gym. Utility messages (alerts, reminders) cost about ₹0.145 each; marketing messages (win-back, campaigns) about ₹1.09 each, bought by the gym as credits.

**Payments.** Members pay for memberships, renewals and PT in the app, or the owner marks a cash payment. The payment route (WhatsApp payments or a payment gateway) is being researched.

**Data.** Stored in India (Mumbai region). Every record belongs to one gym. Members can download or erase their data, as India's DPDP Act requires. Consent for each purpose is asked separately.

**How the product is built.** Two repositories. The app repository holds everything owners, trainers and members see. The movement engine is a separate repository: it runs the camera test, measures the movement and returns scores, and knows nothing about gyms, names or payments. The app calls the engine through a small API.

## 14. Pricing

Pricing is kept outside this public repository.

## 15. Pilot

Ten gyms, starting from three verbal yeses among about five owners we've spoken to. Each gym is set up on a call with us. Go live as soon as the tests are final (biomechanist delivery 15 December 2026). Field calibration of the tests is the bottleneck.

## 16. How we'll know it's working

**Free month: does the workflow stick?** (targets are first guesses)

- Share of new members who get tested: at least 70%
- Trainers who use it each week
- Time from starting the tests to a report in hand: under 10 minutes
- Plans sent to members, and whether trainers keep or rewrite the suggested exercises
- Gyms converting to a paid plan: at least 5 of 10

**Paid period: does it make the gym money?**

- 90-day retention of tested members compared with similar untested members in the same gym (the main metric)
- Trial visitors who become paying members, before and after Lightfoot
- PT sales, before and after Lightfoot
- Renewals on monthly plans
- Members who come back for their 4-week re-test
- At-risk members who return or renew after an offer

**Warning signs we watch every week**

- Share of members who decline the tests, split by gender
- Tests per gym per week, and per trainer
- Re-test rate for PT members compared with plan-track members
- Check-ins per active member

## 17. Risks

Picture a typical mid-size gym in Pune: about 400 members paying roughly ₹1,500 a month, an owner rarely on the floor, 4 floor trainers on ₹15,000 to ₹20,000 plus PT commission, and a WhatsApp group plus an Excel sheet for a CRM. We sell them Lightfoot in January. Below is why it could be dead by April, what we do about each risk, and the early signal that warns us. The biggest risks are social (judgement, trust) and about incentives (trainers exposed, return on investment invisible). Accuracy matters, but it's not what kills us first.

### Members

**A bad score demotivates beginners.** "Your knee caves and your hips are stiff" tells a nervous beginner they're broken.
*What we do:* strengths first, at most 3 focus areas worded as things to unlock, the day-one number framed as a baseline to beat. Red, amber and green detail sits in the trainer's view.
*Early signal:* 30-day attendance of tested members against similar untested members.

**It smells like a sales trap.** "They found a problem, and the fix is ₹6,000 of PT."
*What we do:* every paying member gets a plan they can follow on their own. The report never mentions PT or prices. Recommending PT is the trainer's conversation, backed by the report.
*Early signal:* a one-tap "Was this useful?" after the report, plus trainer feedback.

**Nobody comes back for the re-test.** Many members are irregular by week 4.
*What we do:* a re-test takes about 2 minutes, whenever a due member is spotted on the floor, with no appointment. Trainers see a re-tests due list; the member gets a WhatsApp invite. The before and after card is the reward for showing up.
*Early signal:* re-test completion at 4 to 6 weeks among members who still attend.

### Trainers

**The re-test exposes them.** If a PT member hasn't improved, the data says so in front of the member and the owner, so trainers may quietly skip risky re-tests.
*What we do:* in the pilot, reward re-tests completed, not improvement. Attendance sits next to progress. The owner sees trends per trainer, not individual bad results. A flat result prompts "plan adjusted", with a reason.
*Early signal:* re-test rate per trainer, and whether PT members get re-tested less than plan-track members.

**There's no time when it matters.** Peak hours are when members are in and trainers are busiest.
*What we do:* suggest a dedicated spot for testing, with a phone stand fixed in under a minute. Floor checks fill quiet moments.
*Early signal:* median time per test from app logs, and tests by hour of day.

**Ego, and trainers who leave.** "I don't need an app to see a bad squat."
*What we do:* sell it to trainers as an aid and the starting point for their PT pitch. Trainer profiles and PT booking put their name in front of members.
*Early signal:* active trainers per gym per week, and how long a new trainer takes to run a first test.

### Owner

**Return on investment can't be proven.** A PT sale three weeks after a test doesn't show up as "Lightfoot did this".
*What we do:* before and after numbers for trial conversion, PT sales and renewals on the dashboard, and at-risk saves counted. We don't add a direct attribution tap.
*Early signal:* the change in the gym's paid and PT sales.

**Nobody enforces it, and it dies silently.**
*What we do:* a weekly WhatsApp digest showing checks per trainer, so a drop is visible in week 2, not month 3. During the pilot we review usage weekly and call any gym whose tests fall by half for two weeks running.
*Early signal:* tests per gym per week.

### Workflow and other risks

**Double entry.** Member details already live in a register or another app.
*What we do:* a member needs only a name and phone number, in under 20 seconds; self sign-up moves the typing to the member; the existing list comes in by Excel import at setup.

**Accuracy in real gyms.** Bad lighting, baggy clothes, phones at odd angles. Field testing and calibration with the biomechanist is the critical path. Angles change with phone distance, so capture checks distance as well as height and tilt.

**Health and liability.** Safeguards: biomechanist-signed rules, a health screen that pauses tests on a red result, trainer review of every plan, pain reports that remove exercises, and clear wording that this is not medical advice.

**Privacy law.** India's DPDP Act requires clear notice, separate consent for each purpose, and the rights to access and erase. Stored video raises the stakes, which is why the training opt-in is separate and faces are blurred.

**"I'll just ask ChatGPT."** It can write a workout plan. It can't measure how you move or check on you four weeks later.

## 18. Numbers to confirm

These are working assumptions, used in the flows above. Change any of them.

- Lead follow-ups on day 1, 3 and 7; lead closed after 14 silent days.
- Day 14 "how is it going" nudge for new members.
- Re-test requests: free, at least 14 days apart, trainer can override, escalate to the owner after 72 hours.
- Win-back on day 3, 14 and 30 after lapse; gone after day 30.
- A fresh baseline for anyone back after more than 8 weeks away.
- A red health screen pauses tests until clearance is noted.
- Pain: 7 to 10 removes exercises for that area; the same area twice in 14 days refers to a physio.
- Check-in radius of 150 m.

## 19. Open questions

- The final test list, methods and reference values (biomechanist, 15 December).
- How much the plan engine produces in v1: warm-up and corrective work plus main-lift picks, or a full programme.
- Payment route: WhatsApp payments or a payment gateway.
- Which tests stay accurate when the phone is handheld rather than on a stand. This decides how fast floor checks can be.
- Do we supply each pilot gym with a phone and stand, or just recommend one?
- What trainers get for running re-tests during the pilot, and who pays for it.
- Do we need a pre-pilot baseline of each gym's numbers, given January joining peaks?
- What we need to see in the pilot before considering a consumer app.

## 20. Decision log

| Date | Decision |
| --- | --- |
| 1 Dec 2026 | Four member goals; overall fitness score from the core tests only; the biomechanist writes measurement definitions in her own words |
| 3 Dec 2026 | Gyms first, owner pays; no ERP; no direct PT attribution; report verdicts from biomechanist-signed rules |
| 7 Dec 2026 | Biomechanist engaged; final delivery 15 December |
| 8 Dec 2026 | This BRD is background; recent decisions win where they differ |
| 8 Dec 2026 | Core loop: test on trial day, convert, then a plan track or a PT track |
| 8 Dec 2026 | PT booking, trainer profiles, renewals and online payment are in the pilot |
| 8 Dec 2026 | At-risk: two fixed rules (no visit 7 days; ends within 7 days unrenewed), not editable; pain is not a risk rule; at-risk members get an offer |
| 8 Dec 2026 | Full test videos are recorded and stored; one plain line at sign-up; training opt-in after the first report |
| 8 Dec 2026 | Check-in is a location check, 1 point a day, gym-funded rewards |
| 8 Dec 2026 | No front desk role; one WhatsApp number per gym; app with no download plus WhatsApp alerts |
| 8 Dec 2026 | Self sign-up in the pilot; trainer still runs the tests |
| 8 Dec 2026 | Two repositories: the app, and the movement engine; data hosted in Mumbai |
| 8 Dec 2026 | Product name: Lightfoot |
