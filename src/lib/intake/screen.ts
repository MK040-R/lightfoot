import type { ScreenLevel } from "@/generated/prisma/enums";

/**
 * Health screen: green goes ahead, amber means the trainer checks the answers with the member
 * and some tests may be restricted, red pauses tests until a doctor's clearance is noted.
 *
 * PLACEHOLDER until the biomechanist signs it off. Pure so it can be unit tested and versioned
 * with RULES_VERSION (stored on every intake).
 */
export const RED_KEYS = new Set([
  "chest_pain",
  "dizziness_fainting",
  "doctor_supervised_only",
  "hypertension_uncontrolled",
  "surgery_recent",
]);

export function healthScreen(keys: readonly string[]): { level: ScreenLevel; redReasons: string[] } {
  const redReasons = keys.filter((k) => RED_KEYS.has(k));
  if (redReasons.length) return { level: "red", redReasons };
  return { level: keys.length ? "amber" : "green", redReasons: [] };
}

/** What the member reads about their result. No medical advice, just what happens next. */
export const SCREEN_COPY: Record<ScreenLevel, { title: string; body: string }> = {
  green: {
    title: "You're good to go",
    body: "Nothing in your answers needs checking. Your trainer will take you through your movement test.",
  },
  amber: {
    title: "Your trainer will go over a few answers with you",
    body: "Some of your answers mean your trainer will check a couple of things with you before your movement test, and may skip a test or two.",
  },
  red: {
    title: "We need a note from your doctor first",
    body: "Some of your answers mean a doctor should say you're fine to exercise before your movement test. Show the note to your trainer and they'll take it from there. You can still use the app meanwhile.",
  },
};
