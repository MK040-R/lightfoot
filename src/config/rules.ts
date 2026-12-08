/**
 * Product rules in one versioned place (design rule 7). Every decision these drive stores
 * RULES_VERSION next to it. Bump the version whenever a value changes.
 * Values marked PLACEHOLDER wait for the biomechanist.
 */
export const RULES_VERSION = "2026-12-08.1";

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
  pain: {
    removeExercisesAtScore: 7, // PLACEHOLDER until the biomechanist signs it
    referSameAreaTimes: 2,
    referWithinDays: 14,
  },
  checkIn: {
    radiusM: 150,
    pointsPerDay: 1,
  },
  followUps: {
    leadDays: [1, 3, 7],
    leadCloseAfterSilentDays: 14,
    winBackDays: [3, 14, 30],
  },
  report: {
    maxFocusAreas: 3,
  },
} as const;
