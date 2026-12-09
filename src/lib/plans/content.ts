import { z } from "zod";
import library from "@/data/exercise-library.json";
import { EQUIPMENT_GROUPS, ITEM_BY_KEY, canDo, capabilities } from "@/lib/gym-setup/equipment";

/**
 * Workout plan content, shared by trainer plans (plan_templates.content) and the copy a member
 * gets (plan_versions.content). Kept as JSON so the plan engine can write the same shape later.
 *
 * An item points at an exercise by `ref`:
 *   lib:<id>   one of the 55 exercises in src/data/exercise-library.json
 *   eq:<key>   a machine from the equipment catalogue (leg press, pec deck, treadmill…)
 *   custom     anything else; the trainer types the name
 * The name is stored too, so a plan still reads right if the library changes.
 */
export const LIMITS = { days: 7, itemsPerDay: 20, name: 80, note: 200 } as const;

const item = z.object({
  ref: z.string().regex(/^(lib:[a-z0-9_]+|eq:[a-z0-9_]+|custom)$/, "Unknown exercise"),
  name: z.string().trim().min(1, "Every exercise needs a name").max(LIMITS.name),
  sets: z.number().int().min(1).max(10).nullable(),
  reps: z.string().trim().max(16), // "10", "8-12", "30 s", "10 min"
  restS: z.number().int().min(0).max(600).nullable(),
  perSide: z.boolean().default(false),
  note: z.string().trim().max(LIMITS.note).default(""),
});
const day = z.object({
  name: z.string().trim().min(1, "Name each day").max(40),
  items: z.array(item).max(LIMITS.itemsPerDay, `At most ${LIMITS.itemsPerDay} exercises a day`),
});
export const contentSchema = z.object({
  days: z.array(day).min(1, "Add at least one day").max(LIMITS.days, `At most ${LIMITS.days} days`),
}).refine((c) => c.days.some((d) => d.items.length), "Add at least one exercise");

export type PlanItem = z.infer<typeof item>;
export type PlanDay = z.infer<typeof day>;
export type PlanContent = z.infer<typeof contentSchema>;

export const LEVELS = [
  { key: "beginner", label: "Beginner" },
  { key: "intermediate", label: "Intermediate" },
  { key: "advanced", label: "Advanced" },
] as const;

/** Read stored content; anything malformed reads as an empty plan instead of crashing a page. */
export function readContent(value: unknown): PlanContent {
  const p = contentSchema.safeParse(value);
  return p.success ? p.data : { days: [] };
}

/** "3 × 10 each side · rest 60 s" */
export function doseText(i: Pick<PlanItem, "sets" | "reps" | "restS" | "perSide">): string {
  const main = [i.sets ? `${i.sets} ×` : "", i.reps, i.perSide ? "each side" : ""].filter(Boolean).join(" ");
  return [main, i.restS ? `rest ${i.restS} s` : ""].filter(Boolean).join(" · ");
}

export function countItems(c: PlanContent): number {
  return c.days.reduce((n, d) => n + d.items.length, 0);
}

// ─────────────── The exercise picker ───────────────

type LibExercise = {
  id: string; name: string; pattern: string; role: string; level: number; equipment: string[];
  defaultDose?: { sets?: number; reps?: number; seconds?: number; perSide?: boolean; restS?: number } | null;
  cues?: string[];
};
const LIB = (library as { exercises: LibExercise[] }).exercises;

export type PickerOption = {
  ref: string;
  name: string;
  group: string; // shown as a heading in the picker
  available: boolean; // the gym has what it needs
  needs: string; // "dumbbell, bench" or "" for bodyweight
  dose: { sets: number | null; reps: string; restS: number | null; perSide: boolean };
  cues: string[];
};

const PATTERN_LABEL: Record<string, string> = {
  squat: "Squat", hinge: "Hinge", lunge: "Lunge", push_horizontal: "Push", push_vertical: "Overhead press",
  pull_horizontal: "Row", pull_vertical: "Pull-down", carry: "Carry", core: "Core", mobility: "Mobility",
};
const ROLE_GROUP: Record<string, string> = { mobility: "Warm-up and mobility", activation: "Activation", integration: "Movement practice", main: "Main lifts" };
/** Catalogue groups whose items are exercises in themselves. */
const MACHINE_GROUPS: Record<string, { group: string; dose: PickerOption["dose"] }> = {
  selectorised: { group: "Machines", dose: { sets: 3, reps: "10-12", restS: 60, perSide: false } },
  plate_loaded: { group: "Machines", dose: { sets: 3, reps: "8-12", restS: 90, perSide: false } },
  cardio: { group: "Cardio", dose: { sets: null, reps: "10 min", restS: null, perSide: false } },
};

function libDose(e: LibExercise): PickerOption["dose"] {
  const d = e.defaultDose;
  if (!d) return { sets: 3, reps: e.level >= 3 ? "6-8" : "8-12", restS: 90, perSide: e.equipment.length === 0 && /lunge|split|single/.test(e.id) };
  return { sets: d.sets ?? null, reps: d.seconds ? `${d.seconds} s` : d.reps ? String(d.reps) : "", restS: d.restS ?? null, perSide: Boolean(d.perSide) };
}

/**
 * Everything a trainer can put in a plan: the library (marked available or not for this gym's
 * equipment) and the gym's own machines. Unavailable library exercises stay listed, last, so a
 * trainer can still plan for home or a gym that's adding kit.
 */
export function pickerOptions(gymItemKeys: string[]): PickerOption[] {
  // Equipment not set up yet: don't hide anything.
  const unknown = gymItemKeys.length === 0;
  const caps = capabilities(gymItemKeys);
  const lib: PickerOption[] = LIB.map((e) => ({
    ref: `lib:${e.id}`,
    name: e.name,
    group: e.role === "main" ? `${ROLE_GROUP.main}: ${PATTERN_LABEL[e.pattern] ?? e.pattern}` : ROLE_GROUP[e.role] ?? e.role,
    available: unknown || canDo(caps, e),
    needs: e.equipment.filter((q) => !q.endsWith("_optional")).map((q) => q.replace(/_or_/g, " or ").replace(/_/g, " ")).join(", "),
    dose: libDose(e),
    cues: e.cues ?? [],
  }));
  const have = new Set(gymItemKeys);
  const machines: PickerOption[] = EQUIPMENT_GROUPS.filter((g) => MACHINE_GROUPS[g.id]).flatMap((g) =>
    g.items.filter((i) => unknown || have.has(i.key)).map((i) => ({
      ref: `eq:${i.key}`, name: i.name, group: MACHINE_GROUPS[g.id]!.group, available: true, needs: "", dose: MACHINE_GROUPS[g.id]!.dose, cues: [],
    })),
  );
  return [...machines, ...lib].sort((a, b) => Number(b.available) - Number(a.available));
}

/** Cues for a stored item (library exercises only). */
export function cuesFor(ref: string): string[] {
  return ref.startsWith("lib:") ? LIB.find((e) => `lib:${e.id}` === ref)?.cues ?? [] : [];
}

/** True if the ref names something that exists (custom always does). */
export function knownRef(ref: string): boolean {
  if (ref === "custom") return true;
  if (ref.startsWith("lib:")) return LIB.some((e) => `lib:${e.id}` === ref);
  if (ref.startsWith("eq:")) return ITEM_BY_KEY.has(ref.slice(3));
  return false;
}
