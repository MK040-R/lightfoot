import library from "@/data/exercise-library.json";

/**
 * Equipment checklist. Keys match the exercise library's `equipment` field. Library entries
 * like "rack_or_trx" need any one of the parts; "*_optional" never blocks an exercise.
 */
export const EQUIPMENT: Record<string, string> = {
  dumbbell: "Dumbbells", barbell: "Barbell", kettlebell: "Kettlebells", plate: "Weight plates", trap_bar: "Trap bar",
  landmine: "Landmine", rack: "Squat rack", bench: "Bench", pull_up_bar: "Pull-up bar", cable: "Cable machine",
  box: "Plyo box or step", trx: "TRX or suspension straps", wall: "Clear wall space", band: "Resistance bands",
  miniband: "Mini bands", foam_roller: "Foam roller", dowel: "Dowel or PVC stick", slant_board: "Slant board",
};

export const EQUIPMENT_GROUPS: [string, string[]][] = [
  ["Free weights", ["dumbbell", "barbell", "kettlebell", "plate", "trap_bar", "landmine"]],
  ["Racks and stations", ["rack", "bench", "pull_up_bar", "cable", "box", "trx", "wall"]],
  ["Small kit", ["band", "miniband", "foam_roller", "dowel", "slant_board"]],
];

export const EQUIPMENT_KEYS = Object.keys(EQUIPMENT);

type LibExercise = { id: string; role: string; equipment: string[] };
export const LIBRARY = (library as { libraryVersion: string; exercises: LibExercise[] }).exercises;
export const LIBRARY_VERSION = (library as { libraryVersion: string }).libraryVersion;

/** True if a gym with `have` can do the exercise. */
export function canDo(have: Iterable<string>, exercise: { equipment: string[] }): boolean {
  const set = new Set(have);
  return exercise.equipment.every((req) => req.endsWith("_optional") || req.split("_or_").some((k) => set.has(k)));
}

/** How many library exercises use this piece of kit (as a requirement or an option). */
export function usesCount(key: string): number {
  return LIBRARY.filter((e) => e.equipment.some((q) => q.replace(/_optional$/, "").split("_or_").includes(key))).length;
}

export const ROLE_LABEL: Record<string, string> = { mobility: "Warm-up and mobility", activation: "Activation", main: "Main lifts", integration: "Finishers" };

export function coverage(have: Iterable<string>) {
  const list = [...have];
  const total = LIBRARY.length;
  const available = LIBRARY.filter((e) => canDo(list, e)).length;
  const byRole = Object.keys(ROLE_LABEL).map((r) => {
    const all = LIBRARY.filter((e) => e.role === r);
    return { role: r, label: ROLE_LABEL[r]!, available: all.filter((e) => canDo(list, e)).length, total: all.length };
  });
  return { total, available, byRole };
}
