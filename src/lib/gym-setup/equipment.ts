import catalogue from "@/data/equipment-catalogue.json";
import library from "@/data/exercise-library.json";

/**
 * Equipment catalogue: every kind of kit an Indian commercial gym or studio might own.
 * The list lives in src/data/equipment-catalogue.json; this file only reads it.
 *
 * Two kinds of key:
 * - item keys (catalogue `key`): what the owner ticks and what gym_equipment stores.
 * - capability keys (catalogue `provides`): what the exercise library asks for, e.g. "rack".
 *   Several items can provide one capability (a power rack, half rack and Smith all give "rack").
 * The 18 keys saved before the catalogue existed are kept as item keys, so old rows still load.
 */

export type EquipmentItem = {
  key: string;
  name: string;
  aliases: string[];
  /** What the count means ("machines", "pairs"…). Null: not countable, tick only. */
  unit: string | null;
  provides: string[];
  group: string;
  /** 3D render in public/equipment (webp, 256 px, white background), so owners can tell machines apart by sight. */
  image: string | null;
};
export type EquipmentGroup = { id: string; name: string; hint: string; items: EquipmentItem[] };
export type EquipmentPreset = { id: string; name: string; description: string; items: Record<string, number | null> };
/** One ticked item. quantity null = ticked without a count. */
export type HaveItem = { key: string; quantity: number | null };

type RawItem = { key: string; name: string; aliases: string[]; unit?: string | null; provides?: string[]; image?: string };
type RawGroup = { id: string; name: string; hint: string; unit: string | null; items: RawItem[] };
const raw = catalogue as unknown as { catalogueVersion: string; groups: RawGroup[]; presets: EquipmentPreset[] };

export const CATALOGUE_VERSION = raw.catalogueVersion;
export const EQUIPMENT_GROUPS: EquipmentGroup[] = raw.groups.map((g) => ({
  id: g.id,
  name: g.name,
  hint: g.hint,
  items: g.items.map((i) => ({
    key: i.key,
    name: i.name,
    aliases: i.aliases,
    unit: i.unit === undefined ? g.unit : i.unit,
    provides: i.provides ?? [],
    group: g.id,
    image: i.image ?? null,
  })),
}));
export const EQUIPMENT_ITEMS: EquipmentItem[] = EQUIPMENT_GROUPS.flatMap((g) => g.items);
export const ITEM_BY_KEY: ReadonlyMap<string, EquipmentItem> = new Map(EQUIPMENT_ITEMS.map((i) => [i.key, i]));
export const EQUIPMENT_KEYS = EQUIPMENT_ITEMS.map((i) => i.key);
export const PRESETS: EquipmentPreset[] = raw.presets;
/** Groups where at least one item has a picture; rows there keep a picture-sized gap so names line up. */
export const GROUPS_WITH_ART = new Set(EQUIPMENT_ITEMS.filter((i) => i.image).map((i) => i.group));

export const MAX_QUANTITY = 999;

/** Capability keys a set of ticked items gives the gym. */
export function capabilities(itemKeys: Iterable<string>): Set<string> {
  const out = new Set<string>();
  for (const k of itemKeys) for (const c of ITEM_BY_KEY.get(k)?.provides ?? []) out.add(c);
  return out;
}

// ---------- exercise coverage (kept from the first version; works on capabilities) ----------

type LibExercise = { id: string; role: string; equipment: string[] };
export const LIBRARY = (library as { libraryVersion: string; exercises: LibExercise[] }).exercises;
export const LIBRARY_VERSION = (library as { libraryVersion: string }).libraryVersion;

/** True if a gym with these capabilities can do the exercise. */
export function canDo(have: Iterable<string>, exercise: { equipment: string[] }): boolean {
  const set = new Set(have);
  return exercise.equipment.every((req) => req.endsWith("_optional") || req.split("_or_").some((k) => set.has(k)));
}

/** How many library exercises an item helps with (as a requirement or an option). */
export function usesCount(itemKey: string): number {
  const caps = ITEM_BY_KEY.get(itemKey)?.provides ?? [];
  if (!caps.length) return 0;
  return LIBRARY.filter((e) => e.equipment.some((q) => q.replace(/_optional$/, "").split("_or_").some((c) => caps.includes(c)))).length;
}

export const ROLE_LABEL: Record<string, string> = { mobility: "Warm-up and mobility", activation: "Activation", main: "Main lifts", integration: "Finishers" };

/** Exercise coverage for a set of ticked item keys. */
export function coverage(itemKeys: Iterable<string>) {
  const caps = capabilities(itemKeys);
  const total = LIBRARY.length;
  const available = LIBRARY.filter((e) => canDo(caps, e)).length;
  const byRole = Object.keys(ROLE_LABEL).map((r) => {
    const all = LIBRARY.filter((e) => e.role === r);
    return { role: r, label: ROLE_LABEL[r]!, available: all.filter((e) => canDo(caps, e)).length, total: all.length };
  });
  return { total, available, byRole };
}

// ---------- search ----------

/** Lower case, words only, crude singular ("plates" → "plate", "benches" → "bench"). */
export function normalise(s: string): string {
  return s
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(" ")
    .map((w) => (w.length > 3 && /(ches|shes|xes)$/.test(w) ? w.slice(0, -2) : w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w))
    .join(" ");
}

const SEARCH_INDEX = EQUIPMENT_ITEMS.map((i) => ({ item: i, name: normalise(i.name), terms: [i.name, ...i.aliases].map(normalise) }));

/** Items whose name or an alias contains every word of the query, best first. */
export function searchEquipment(query: string): EquipmentItem[] {
  const q = normalise(query);
  if (!q) return [];
  const words = q.split(" ");
  const scored: { item: EquipmentItem; score: number }[] = [];
  for (const { item, name, terms } of SEARCH_INDEX) {
    let best = -1;
    for (const t of terms) {
      const tw = t.split(" ");
      if (!words.every((w) => tw.some((x) => x.startsWith(w)) || t.includes(w))) continue;
      const score = (t === q ? 100 : 0) + (t.startsWith(q) ? 30 : 0) + (t === name ? 10 : 0) - t.length / 100;
      best = Math.max(best, score);
    }
    if (best >= 0) scored.push({ item, score: best });
  }
  return scored.sort((a, b) => b.score - a.score).map((s) => s.item);
}

// ---------- pasted lists (vendor invoice, WhatsApp note, Excel column) ----------

export type PasteMatch = { line: string; item: EquipmentItem | null; quantity: number | null };

const WEIGHT = /\b\d+(?:\.\d+)?\s*(?:-|to)?\s*(?:\d+(?:\.\d+)?\s*)?(?:kg|kgs|kilo|kilos|lb|lbs)\b/gi;
const ANGLE = /\b\d{2}\s*(?:°|deg\b|degree\b|degrees\b)/gi;
const QTY_PATTERNS = [
  /(?:\bqty\b|\bquantity\b|\bnos?\b\.?|\bcount\b)\s*[:=-]?\s*(\d{1,3})\b/i,
  /(?:^|\s)[x×*]\s*(\d{1,3})\b/i,
  /\b(\d{1,3})\s*(?:x|×|nos?\b\.?|pcs?\b|pieces?\b|units?\b|pairs?\b|sets?\b|machines?\b)/i,
  /(?:[-:=(,]|\s)\s*(\d{1,3})\s*\)?\s*$/,
  /^\s*(\d{1,3})\s*[.)-]?\s+(?=[a-z])/i,
];

function pickQuantity(text: string): { qty: number | null; rest: string } {
  for (const re of QTY_PATTERNS) {
    const m = text.match(re);
    if (!m) continue;
    const n = Number(m[1]);
    if (n >= 1 && n <= MAX_QUANTITY) return { qty: n, rest: text.replace(m[0], " ") };
  }
  return { qty: null, rest: text };
}

/** Best catalogue item for one free-text line, or null. Prefers exact, then the longest name or alias inside the line. */
export function matchLine(text: string): EquipmentItem | null {
  const t = normalise(text);
  if (!t) return null;
  let best: { item: EquipmentItem; score: number } | null = null;
  const padded = ` ${t} `;
  for (const { item, terms } of SEARCH_INDEX) {
    for (const term of terms) {
      if (!term) continue;
      let score = 0;
      if (term === t) score = 1000;
      else if (padded.includes(` ${term} `)) score = term.length * 2;
      else if (t.length >= 4 && ` ${term} `.includes(` ${t} `)) score = t.length;
      if (score > (best?.score ?? 0)) best = { item, score };
    }
  }
  return best?.item ?? null;
}

/** Turn pasted text into catalogue matches, one per non-empty line. Lines that match nothing come back with item null. */
export function parseEquipmentList(text: string): PasteMatch[] {
  return text
    .split(/\r?\n|;|•/)
    .map((l) => l.replace(/\t+/g, " ").trim())
    .filter((l) => /[a-z]/i.test(l))
    .map((line) => {
      const cleaned = line.replace(WEIGHT, " ").replace(ANGLE, " ");
      const { qty, rest } = pickQuantity(cleaned);
      return { line, item: matchLine(rest), quantity: qty };
    });
}

/** Merge items into a have-list. A new count overrides an old one; a missing count keeps the old one. */
export function mergeHave(have: HaveItem[], add: HaveItem[]): HaveItem[] {
  const map = new Map(have.map((h) => [h.key, h.quantity]));
  for (const a of add) map.set(a.key, a.quantity ?? map.get(a.key) ?? null);
  return [...map].map(([key, quantity]) => ({ key, quantity }));
}

export function presetItems(id: string): HaveItem[] {
  const p = PRESETS.find((x) => x.id === id);
  return p ? Object.entries(p.items).map(([key, quantity]) => ({ key, quantity })) : [];
}
