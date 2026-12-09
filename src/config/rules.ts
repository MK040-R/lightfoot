/**
 * Product rules in one versioned place (design rule 7). Every decision these drive stores
 * RULES_VERSION next to it. Bump the version whenever a value changes.
 * Values marked PLACEHOLDER wait for the biomechanist.
 */
export const RULES_VERSION = "2026-12-09.1";

export const RULES = {
  retest: {
    everyDays: 28,
    dueSoonDaysBefore: 7,
    overdueDaysAfter: 7,
    ptQuickCheckEveryDays: 7,
    minDaysBetweenTests: 14, // member re-test requests are refused under this (trainer can override)
    requestEscalateHours: 72,
    freshBaselineAfterDays: 56,
  },
  atRisk: {
    noVisitDays: 7,
    endingWithinDays: 7,
  },
  // Alerts inbox (src/lib/alerts). At-risk and renewal-due use atRisk above; these add the rest.
  alerts: {
    renewalOverdueForDays: 30, // chase an unrenewed membership this long after its end date, then win-back takes over
    trialEndingWithinDays: 2, // only for trials with no "trial ends" follow-up; ended trials alert for trialEndedForDays
    trialEndedForDays: 7,
    snoozeDays: [1, 3, 7],
    syncEveryMinutes: 15, // screens re-run the rules if the last run is older than this; a cron runs them at 02:00
  },
  pain: {
    removeExercisesAtScore: 7, // PLACEHOLDER until the biomechanist signs it
    referSameAreaTimes: 2,
    referWithinDays: 14,
  },
  checkIn: {
    radiusM: 150,
    pointsPerDay: 1,
    // Phones indoors report GPS accuracy of 20 to 100 m. A check-in passes if the reading could be
    // inside the radius given that accuracy, but no more than this much allowance is ever granted.
    gpsAllowanceMaxM: 100,
    streakMinVisitsPerWeek: 2, // a week (Mon to Sun, India time) counts toward the streak at this many visits
  },
  memberships: {
    maxFreezeDaysAtOnce: 90, // one freeze can't run longer than this, whatever the plan allows
    renewalsDueWithinDays: 14, // Sales shows memberships ending within this many days
  },
  pt: {
    memberBookAheadDays: 14, // members see free slots this many days ahead
    memberBookNoticeMins: 120, // members can't book a slot starting sooner than this
    memberCancelNoticeMins: 240, // members can cancel up to this long before; later, they ask the trainer
    markEarlyMins: 30, // a session can be marked done or no-show from this long before it starts
    maxRepeatWeeks: 12,
    lowSessionsLeft: 2, // My day lists packages with this many sessions or fewer left to book
    needsBookingDays: 7, // and PT members with nothing booked in this many days
  },
  trial: {
    defaultDays: 7, // a booked trial runs this many days unless the trainer picks other dates
  },
  followUps: {
    leadDays: [1, 3, 7],
    leadCloseAfterSilentDays: 14,
    winBackDays: [3, 14, 30],
  },
  report: {
    maxFocusAreas: 3,
  },
  intake: {
    heightCm: { min: 100, max: 230 },
    weightKg: { min: 25, max: 250 },
    // Health screen. PLACEHOLDER until the biomechanist signs it: which answers make red
    // (tests paused until clearance is noted) is in src/lib/intake/screen.ts.
    surgeryRedWithinMonths: 3, // surgery more recent than this is red; up to 12 months is amber
    surgeryAskWithinMonths: 12,
  },
} as const;
