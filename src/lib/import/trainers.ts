/**
 * Trainer list, browser side and shared: turn a pasted Excel range, a CSV or a typed table into
 * rows. A gym has a handful of trainers, so there is no column-matching step: headers are
 * recognised when present, otherwise each cell is placed by what it looks like.
 */
import { normalizeIndianPhone } from "@/lib/auth/phone";
import { cellText } from "./parse";

export type TrainerDraft = { name: string; email: string; phone: string; specialities: string; ptPrice: string };
export const EMPTY_TRAINER: TrainerDraft = { name: "", email: "", phone: "", specialities: "", ptPrice: "" };
export const MAX_TRAINER_ROWS = 50;

const HEADERS: Record<keyof TrainerDraft, RegExp> = {
  email: /e-?mail/i,
  phone: /phone|mobile|contact|whats\s*app|cell|^mob/i,
  ptPrice: /price|rate|fee|charge|₹|rs\.?|per\s*session/i,
  specialities: /special|skill|expert|focus|certif/i,
  name: /name|trainer|coach/i,
};
const ORDER: (keyof TrainerDraft)[] = ["email", "phone", "ptPrice", "specialities", "name"];

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function headerMap(row: string[]): Partial<Record<keyof TrainerDraft, number>> | null {
  const map: Partial<Record<keyof TrainerDraft, number>> = {};
  const used = new Set<number>();
  for (const k of ORDER) {
    const i = row.findIndex((h, idx) => !used.has(idx) && h.length < 40 && !EMAIL.test(h) && HEADERS[k].test(h));
    if (i >= 0) { map[k] = i; used.add(i); }
  }
  return map.name !== undefined || map.email !== undefined ? map : null;
}

/** No header row: place each cell by its shape. Email has @, phone is 10 digits, price is a small number, first text is the name. */
function byShape(cells: string[]): TrainerDraft {
  const d: TrainerDraft = { ...EMPTY_TRAINER };
  const rest: string[] = [];
  for (const c of cells) {
    if (!c) continue;
    if (!d.email && EMAIL.test(c)) d.email = c;
    else if (!d.phone && normalizeIndianPhone(c)) d.phone = c;
    else if (!d.ptPrice && /^(₹|rs\.?)?\s*\d{2,5}(\.\d+)?$/i.test(c)) d.ptPrice = c.replace(/[^\d.]/g, "");
    else if (!d.name && /[a-z]/i.test(c)) d.name = c;
    else rest.push(c);
  }
  d.specialities = rest.join(", ");
  return d;
}

/** Rows from a grid (pasted cells, CSV or an Excel sheet). Blank rows dropped. */
export function trainersFromGrid(grid: unknown[][]): TrainerDraft[] {
  const rows = grid.map((r) => r.map(cellText)).filter((r) => r.some(Boolean));
  if (!rows.length) return [];
  const map = headerMap(rows[0]!);
  const body = map ? rows.slice(1) : rows;
  return body
    .map((r) => {
      if (!map) return byShape(r);
      const d: TrainerDraft = { ...EMPTY_TRAINER };
      for (const k of ORDER) if (map[k] !== undefined) d[k] = r[map[k]!] ?? "";
      if (d.ptPrice) d.ptPrice = d.ptPrice.replace(/[^\d.]/g, "");
      return d;
    })
    .filter((d) => d.name || d.email);
}

/** Pasted text from Excel or Google Sheets is tab-separated; a typed list may use commas. */
export function trainersFromText(text: string): TrainerDraft[] {
  const lines = text.replace(/\r/g, "").split("\n").filter((l) => l.trim());
  const sep = lines.some((l) => l.includes("\t")) ? "\t" : lines.some((l) => l.includes(";")) ? ";" : ",";
  return trainersFromGrid(lines.map((l) => l.split(sep).map((c) => c.trim())));
}

export type DraftProblems = Partial<Record<keyof TrainerDraft, string>>;

/** Same rules the server applies, so the owner sees problems before pressing the button. */
export function draftProblems(d: TrainerDraft): DraftProblems {
  const p: DraftProblems = {};
  if (d.name.trim().length < 2) p.name = "Enter a name";
  if (!EMAIL.test(d.email.trim())) p.email = d.email.trim() ? "Not an email" : "Needed for their login";
  if (d.phone.trim() && !normalizeIndianPhone(d.phone)) p.phone = "Not a 10-digit mobile";
  if (d.ptPrice.trim() && !/^\d{1,6}(\.\d{1,2})?$/.test(d.ptPrice.trim())) p.ptPrice = "Numbers only";
  return p;
}

/** The message a trainer gets with their login. */
export function trainerLoginText(t: { name: string; email: string; password: string | null }, gymName: string, origin: string) {
  return [
    `Hi ${t.name.trim().split(/\s+/)[0]}, your Lightfoot login for ${gymName}:`,
    `${origin}/login?as=staff`,
    `Email: ${t.email}`,
    t.password ? `Password: ${t.password}` : "Password: the one you already use for Lightfoot",
    "Change the password after you sign in.",
  ].join("\n");
}
