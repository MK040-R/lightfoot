import { RULES } from "@/config/rules";

/**
 * The intake's questions in plain words, and the keys they store.
 *
 * `Intake.conditions` holds a list of `{ key, detail? }`. Keys that the exercise library knows
 * (its contraindication tags, e.g. `knee_pain`) are used as they are, so the plan engine can read
 * them without a mapping. Other keys (`diabetes`, `chest_pain`...) are for the trainer and the
 * health screen. Members can't tell lumbar flexion from extension intolerance: trainers add those.
 */

export const GOALS = [
  { key: "weight_loss", label: "Lose weight", hint: "Burn fat and feel lighter" },
  { key: "muscle_building", label: "Build muscle", hint: "Get bigger and more toned" },
  { key: "strength_fitness", label: "Get stronger and fitter", hint: "Strength, stamina and moving freely" },
  { key: "event_prep", label: "Train for an event", hint: "A marathon, a trek, a sport" },
] as const;
export type GoalKey = (typeof GOALS)[number]["key"];

/** Yes/no questions that can pause tests. Answering yes adds the key. */
export const WARNING_QUESTIONS = [
  { key: "chest_pain", q: "Do you get chest pain, at rest, in daily life or when you exercise?" },
  { key: "dizziness_fainting", q: "In the last 12 months, have you fainted, or lost your balance because of dizziness?" },
  { key: "doctor_supervised_only", q: "Has a doctor told you to exercise only under medical supervision?" },
] as const;

export const HEART_OPTIONS = [
  { key: "heart_or_bp_controlled", label: "Yes, and it's under control with medicine or treatment" },
  { key: "hypertension_uncontrolled", label: "Yes, and it's not under control, or I'm not sure" },
] as const;

export const CHRONIC_OPTIONS = [
  { key: "diabetes", label: "Diabetes" },
  { key: "asthma", label: "Asthma or another breathing problem" },
  { key: "thyroid", label: "Thyroid problem" },
  { key: "arthritis", label: "Arthritis" },
  { key: "osteoporosis", label: "Osteoporosis (weak bones)" },
  { key: "chronic_other", label: "Something else", detail: true },
] as const;

export const SURGERY_WHEN = [
  { key: "surgery_recent", label: `Less than ${RULES.intake.surgeryRedWithinMonths} months ago` },
  { key: "surgery_past_year", label: `${RULES.intake.surgeryRedWithinMonths} to ${RULES.intake.surgeryAskWithinMonths} months ago` },
] as const;

/** Where the surgery was. Knee and hip map to library tags (knee_surgery_12m, hip_replacement_posterior). */
export const SURGERY_WHERE = [
  { key: "knee_surgery_12m", label: "Knee" },
  { key: "hip_replacement_posterior", label: "Hip replacement" },
  { key: "surgery_back", label: "Back or spine" },
  { key: "surgery_shoulder", label: "Shoulder" },
  { key: "surgery_other", label: "Somewhere else", detail: true },
] as const;

/** Pain and injuries now. Every key here except pain_other is an exercise library tag. */
export const PAIN_OPTIONS = [
  { key: "knee_pain", label: "Knee pain" },
  { key: "patellofemoral_pain", label: "Pain at the front of the knee on stairs or squats" },
  { key: "low_back_pain", label: "Lower back pain" },
  { key: "neck_pain", label: "Neck pain" },
  { key: "shoulder_pain", label: "Shoulder pain" },
  { key: "shoulder_impingement", label: "Pain when lifting an arm overhead" },
  { key: "shoulder_instability", label: "A shoulder that slips or has dislocated" },
  { key: "wrist_pain", label: "Wrist pain" },
  { key: "ankle_sprain_6m", label: "Sprained ankle in the last 6 months" },
  { key: "balance_impaired", label: "Poor balance or falls" },
  { key: "pain_other", label: "Something else", detail: true },
] as const;

export const PREGNANCY_OPTIONS = [
  { key: "pregnancy", label: "Pregnant, less than 20 weeks" },
  { key: "pregnancy_20wk_plus", label: "Pregnant, 20 weeks or more" },
  { key: "postpartum_12wk", label: "Had a baby in the last 12 weeks" },
] as const;

export const MEDICATION_KEY = "regular_medication";

const ALL = [
  ...WARNING_QUESTIONS.map((w) => ({ key: w.key, label: w.q })),
  ...HEART_OPTIONS.map((o) => ({ key: o.key, label: o.key === "heart_or_bp_controlled" ? "Heart condition or high blood pressure, under control" : "Heart condition or high blood pressure, not under control" })),
  ...CHRONIC_OPTIONS,
  ...SURGERY_WHEN.map((o) => ({ key: o.key, label: `Surgery ${o.label.toLowerCase()}` })),
  ...SURGERY_WHERE.map((o) => ({ key: o.key, label: `Surgery: ${o.label.toLowerCase()}` })),
  ...PAIN_OPTIONS,
  ...PREGNANCY_OPTIONS,
  { key: MEDICATION_KEY, label: "Takes medicine regularly" },
];

export const CONDITION_KEYS = ALL.map((c) => c.key) as [string, ...string[]];

const SHORT_LABELS: Record<string, string> = {
  chest_pain: "Chest pain",
  dizziness_fainting: "Fainting or dizziness in the last 12 months",
  doctor_supervised_only: "Doctor said: exercise only under supervision",
};

/** Short plain label for a stored key, for profiles and the trainer's view. */
export const CONDITION_LABELS: Record<string, string> = Object.fromEntries(ALL.map((c) => [c.key, SHORT_LABELS[c.key] ?? c.label]));
