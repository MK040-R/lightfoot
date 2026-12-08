/**
 * Consent and notice wording, versioned. Every consent row stores the version it was given
 * under (design rule 11). Change the text → bump its version; never edit a version in place.
 *
 * Video rule (decided 8 Dec 2026): the movement test IS recorded and the video IS stored, and
 * the copy must say so plainly. Call it a "movement test" (tests/unit/intake.test.ts lists the
 * phrasing that is banned). At sign-up this is a
 * plain line with no tick; the separate opt-in for using recordings to improve scoring comes
 * as a card after the first report (wave 2).
 */
export const CONSENT_WORDING = {
  data_health: {
    version: "data_health.v1",
    text: (gymName: string) =>
      `I agree to ${gymName} and Lightfoot keeping my details and health answers to plan my training. I can ask for them to be deleted at any time.`,
  },
  test_recording: {
    version: "test_recording.v1",
    text: () => "We record your test so your trainer can check your form. Stored privately, deleted whenever you ask.",
  },
} as const;

export type ConsentKind = keyof typeof CONSENT_WORDING;

export const NOT_MEDICAL_ADVICE = "Lightfoot is not medical advice. If anything hurts during a test or a workout, stop and tell your trainer.";
