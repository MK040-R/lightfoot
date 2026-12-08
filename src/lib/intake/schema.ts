import { z } from "zod";
import { RULES } from "@/config/rules";
import { CONDITION_KEYS, GOALS, HEART_OPTIONS, PREGNANCY_OPTIONS, SURGERY_WHEN, SURGERY_WHERE } from "./catalogue";

const oneOf = (keys: readonly { key: string }[]) => new Set(keys.map((k) => k.key));
const HEART = oneOf(HEART_OPTIONS);
const PREG = oneOf(PREGNANCY_OPTIONS);
const WHEN = oneOf(SURGERY_WHEN);
const WHERE = oneOf(SURGERY_WHERE);

const { heightCm, weightKg } = RULES.intake;

export const conditionSchema = z.object({
  key: z.enum(CONDITION_KEYS),
  detail: z.string().trim().max(200).optional(),
});
export type ConditionEntry = z.infer<typeof conditionSchema>;

/** What the intake form sends. Used for the member's own form and the trainer's. */
export const intakeInputSchema = z
  .object({
    heightCm: z.coerce.number().min(heightCm.min, `Height should be between ${heightCm.min} and ${heightCm.max} cm`).max(heightCm.max, `Height should be between ${heightCm.min} and ${heightCm.max} cm`),
    weightKg: z.coerce.number().min(weightKg.min, `Weight should be between ${weightKg.min} and ${weightKg.max} kg`).max(weightKg.max, `Weight should be between ${weightKg.min} and ${weightKg.max} kg`),
    goal: z.enum(GOALS.map((g) => g.key) as [string, ...string[]], "Pick a goal"),
    goalNote: z.string().trim().max(120).optional(),
    conditions: z.array(conditionSchema).max(40),
    agreeData: z.literal(true, "Tick the box to agree, so we can keep your answers"),
  })
  .superRefine((v, ctx) => {
    const keys = v.conditions.map((c) => c.key);
    if (new Set(keys).size !== keys.length) ctx.addIssue({ code: "custom", message: "An answer was sent twice", path: ["conditions"] });
    const count = (set: Set<string>) => keys.filter((k) => set.has(k)).length;
    if (count(HEART) > 1) ctx.addIssue({ code: "custom", message: "Pick one answer about heart and blood pressure", path: ["conditions"] });
    if (count(PREG) > 1) ctx.addIssue({ code: "custom", message: "Pick one answer about pregnancy", path: ["conditions"] });
    if (count(WHEN) > 1) ctx.addIssue({ code: "custom", message: "Pick when your surgery was", path: ["conditions"] });
    if ((count(WHEN) > 0) !== (count(WHERE) > 0)) ctx.addIssue({ code: "custom", message: "Tell us when and where your surgery was", path: ["conditions"] });
  });

export type IntakeInput = z.infer<typeof intakeInputSchema>;
