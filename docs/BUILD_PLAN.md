# Lightfoot: build plan

Version 1, 8 December 2026. Follows the loop: test, convert, train, re-test, renew.

## The short version

- **Connect to the movement engine now, with the one test it has** (the overhead squat). Don't wait for the biomechanist's 10 to 15 tests.
- **Build the app in four waves,** each ending with something a gym can use: (1) foundation and sign-up, (2) test and convert, (3) train and re-test, (4) renew and keep.
- **New tests become data, not app changes.** The engine keeps a catalogue of tests; the app reads it. When a new test is ready in the engine, it shows up in the app with no app release.
- **The engine needs changes before the app can call it.** We can't reach the engine repository today, so the first decision is who makes those changes (see "Who changes the engine").
- **Aim for one gym testing members by the first week of January,** to catch the New Year rush of joiners. The full pilot starts after wave 3.

## Why connect now rather than wait

1. **The hard part of connecting is the same for 1 test or 15.** Signing in across two systems, opening the camera page from the app, getting results back, serving videos, deleting a member's data. Solving it with the squat means each later test is just another entry in the catalogue.
2. **Waiting stacks the delays end to end.** Tests arrive from 15 December, then each needs engine work and checking. If the connection only starts then, wave 2 slips into February and the January rush is gone.
3. **Real gyms find capture problems early.** Accuracy in real gyms is the top risk. Every week the squat runs in a gym is a week of light, clothing and phone-angle problems found before the real tests land.

**The catch:** a report with one test is not the product. A gym can use wave 2 to test trial visitors and show the report, but we don't call it the pilot until at least the 2 core tests are live.

## The four waves

Estimates assume one developer working with Claude, and they're guesses until wave 1 shows the real pace. Dates are in India time.

### Wave 1: Foundation and sign-up (9 to 19 December)

- Gym setup: gym profile, hours, equipment list
- Owner and trainer logins; trainers see only their assigned members
- Excel import of existing members
- Leads and members: add in under 20 seconds, follow-ups, trials
- Self sign-up by QR code, link or WhatsApp "JOIN": name, phone, one-time code
- Intake (height, weight, goal, health conditions) with the health screen, and consent
- Member app shell: opens from a link, saves to the home screen, Home and Me screens

**Done when** an owner can set up a gym, import members, add a lead, and a member can sign up from a QR code and finish intake on their phone.

### Wave 2: Test and convert (15 December to 9 January)

- Engine connection, using the overhead squat as the only test (see below)
- Tests screens: start a test from the member's profile, see history
- Report in the app: strengths first, at most 3 focus areas, video playback for the trainer
- Convert to paid: membership plans and PT packages set by the owner, member picks the plan track or the PT track
- Payment marked manually by the owner (cash, UPI, card at the desk)
- Training opt-in card after the first report

Starts while wave 1 finishes, because the engine work runs in parallel.

**Done when** a trainer can take a trial visitor from sign-up to a report on the spot, and the owner can convert them to a paid member on either track.

### Wave 3: Train and re-test (12 to 30 January)

- Plan engine: drafts a plan from the results, goal, health conditions and the gym's equipment; trainer edits and approves
- Member Plan screen: today's workout, gym or home version, tick done, "This hurt"
- Pain reports with the trainer alert rules
- Trainer profiles and PT slot booking
- Member Progress screen: reports, before and after
- Re-test clock (every 4 weeks, weekly quick check for PT), due lists, member re-test requests
- Trainer "My day" list
- **The biomechanist's tests are added to the engine as they're ready.** The app needs no change for each one.

**Done when** a member trains from an approved plan, a trainer sees who is due for a re-test, and a re-test produces a before and after card and a new plan version. This is when the pilot starts properly.

### Wave 4: Renew and keep (February)

- Payments through WhatsApp, renewals, upgrades to PT in the app
- Location check-in (within about 150 m) with points and gym-funded rewards
- Nightly at-risk check (no visit in 7 days; ends within 7 days unrenewed)
- At-risk offers and win-back messages
- Owner dashboard on live data
- Weekly digest and monthly summary on WhatsApp
- Messages inbox, templates, campaigns and credits

**Done when** the at-risk list fills itself every night, a member can renew and pay from a WhatsApp link, and the owner's dashboard shows real numbers.

**Starts early:** applying for the WhatsApp Business number and message templates takes days to weeks, so that paperwork begins in wave 2 even though the features land in wave 4.

## Connecting to the movement engine

### How the two talk

```mermaid
sequenceDiagram
  participant T as Trainer's phone
  participant A as Lightfoot app
  participant E as Movement engine
  A->>E: 1. Start test (gym key, anonymous member id, tests, return address)
  E-->>A: session id + capture link
  A->>T: 2. Open capture link
  T->>E: Records tests on the engine's camera page
  E-->>T: Back to the app
  E->>A: 3. Results (signed): per test scores, quality notes, video and skeleton links
  A->>A: Save results, show report
```

The app also needs to: list the tests the engine offers, fetch a session's results again, get a fresh video link, mark a video as opted in for training, and delete a member's videos on request.

The engine never receives names or phone numbers, only an anonymous member id from the app.

### What changes in the engine

Today the engine is a standalone app: trainers sign in with email, create participants, record the squat, and see a report. Analysis runs on the phone, which is good and stays. To work as Lightfoot's engine it needs:

| Change | What it means | Size |
| --- | --- | --- |
| Gym keys | Each gym gets its own key. Every call carries it, and the engine keeps each gym's data apart. | Small |
| Start test call | Creates a session for an anonymous member and a list of tests, and returns a capture link that works once and expires. | Small |
| Capture page without the engine's own login | The camera page opens from the capture link, so the trainer doesn't sign in twice. | Medium |
| Results sent back | When a session finishes, the engine sends the results to the app, signed so the app can trust them, and retries if the app is down. | Medium |
| Test catalogue | Tests described as data: name, version, type, camera view, what it measures, instructions, scoring bands. The squat is the first entry. The app reads the list. | Medium |
| Three general test types | One measuring routine per type: angle or range of motion, reps in a fixed time, reps or hold time to failure. Most of the biomechanist's tests then become catalogue entries, with new code only when a movement needs a new measurement. | Large, and the most valuable |
| Video controls | Fresh video links, a training opt-in flag per video, delete a member's videos, and the retention rules (all kept in the pilot). | Small |
| Data in India | The engine's database and video storage in Supabase's Mumbai region, same as the app. If it's elsewhere today, move it before real members are tested. | Small, if done before the pilot |

The squat's existing measurement code, capture checks (framing, tilt, steadiness, phone height) and tests all stay.

### Who changes the engine

We can't see or change the engine repository today; changes reach us only as zip files. Two ways forward:

1. **Recommended: pgmills gives us access.** pgmills adds our GitHub account to the engine repository and installs the Claude GitHub app on it. We make the changes as pull requests and pgmills's developer reviews and merges them. This is the fastest route, and the people who design the connection also build it.
2. **pgmills's developer builds it from our spec.** We write the exact contract (calls, fields, signing, errors) and a test suite their developer runs. Slower, with a round trip for every question.

Either way, put in writing who owns the engine code, the test catalogue and the recorded data before pilot videos are stored. This has been open since the build spec.

### So the app never waits on the engine

The app is built against a **stand-in engine**: a small fake inside the app repository that follows the same contract and returns stored squat results. Waves 1 and 2 move at full speed, and the real engine replaces the stand-in with a settings change once its changes are merged.

## How a new test gets added after 15 December

1. The biomechanist sends the test: how it's done, what's measured, the cut-offs.
2. We map it to one of the three test types and write its catalogue entry. New measurement code only if the type doesn't cover it.
3. We check it against hand measurements on recorded clips (2D, using a tool like Kinovea), and against 3D motion capture where she says 2D isn't enough.
4. The entry goes live in the engine. Lightfoot lists it the same day, and the goal-to-test mapping picks it up.

## How we work

- Every code change goes through a pull request; nothing is pushed straight to main.
- Two environments: one for building and testing, one for pilot gyms, both in Mumbai.
- Secrets stay out of the repository, which is public.
- The clickable prototype already has most screens, so each wave ports screens onto real data rather than designing them again.

## What's needed from you

| Needed | By when | Why |
| --- | --- | --- |
| Choose who changes the engine, and ask pgmills | Now | Wave 2's connection depends on it |
| Written note with pgmills on ownership of the engine, tests and data | Before pilot videos are stored | Avoids a dispute over the most valuable asset |
| Pick a first gym to try wave 2 in early January | Mid December | Catches the New Year joiners |
| WhatsApp provider and number for that gym | Start of wave 2 | Approvals take days to weeks |
| Payment route through WhatsApp | Start of wave 4 | Your research |
| Make the repository private, or confirm it stays public | Any time | It's public today |
