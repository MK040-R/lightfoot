/**
 * Member import, browser side and shared: read a CSV, guess which column is which, and turn
 * spreadsheet rows into plain text records. Validation against the gym happens on the server
 * (./members.ts). No file is uploaded: only the mapped columns are sent.
 */

export const IMPORT_FIELDS = [
  { key: "name", label: "Name", required: true, hint: "Member's full name" },
  { key: "phone", label: "Phone", required: true, hint: "10-digit mobile number" },
  { key: "status", label: "Type", required: false, hint: "Member, PT, trial or enquiry. Blank means member." },
  { key: "trainer", label: "Trainer", required: false, hint: "Must match a trainer's name in the app" },
  { key: "joined", label: "Joined on", required: false, hint: "Date they joined" },
  { key: "endsOn", label: "Membership ends", required: false, hint: "Used for renewal reminders" },
] as const;

export type ImportField = (typeof IMPORT_FIELDS)[number]["key"];
export type ImportRow = { row: number } & Partial<Record<ImportField, string>>;
export type ColumnMap = Partial<Record<ImportField, number>>;

export const MAX_IMPORT_ROWS = 4000;

/** RFC 4180-ish CSV: quoted fields, doubled quotes, commas/newlines inside quotes, CRLF. Also handles ; or tab separators. */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^﻿/, "");
  const firstLine = src.slice(0, src.search(/\r?\n|$/));
  const counts = { ",": 0, ";": 0, "\t": 0 } as Record<string, number>;
  let inQ = false;
  for (const ch of firstLine) {
    if (ch === '"') inQ = !inQ;
    else if (!inQ && ch in counts) counts[ch]!++;
  }
  const [best, n] = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]!;
  const sep = n > 0 ? best : ",";

  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]!;
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') { field += '"'; i++; } else quoted = false;
      } else field += ch;
    } else if (ch === '"' && field === "") quoted = true;
    else if (ch === sep) { row.push(field); field = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(field); rows.push(row); row = []; field = "";
    } else field += ch;
  }
  if (field !== "" || row.length) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

const GUESSES: Record<ImportField, RegExp> = {
  name: /^(member\s*)?(full\s*)?name$|^member$|^client(\s*name)?$|^customer(\s*name)?$/i,
  phone: /phone|mobile|contact|whats\s*app|cell|^mob\.?(\s*no\.?)?$/i,
  status: /^(type|status|plan|membership(\s*type)?|package|category)$/i,
  trainer: /trainer|coach|instructor/i,
  joined: /join|start|admission|since|enrol/i,
  endsOn: /end|expir|valid|renew|due/i,
};

/** Best guess of which column holds each field, from the header row. */
export function guessColumns(headers: string[]): ColumnMap {
  const map: ColumnMap = {};
  const used = new Set<number>();
  // Most specific first, so "Membership end date" goes to endsOn before status grabs it.
  for (const key of ["phone", "trainer", "endsOn", "joined", "name", "status"] as ImportField[]) {
    const i = headers.findIndex((h, idx) => !used.has(idx) && GUESSES[key].test(h.trim()));
    if (i >= 0) { map[key] = i; used.add(i); }
  }
  if (map.name === undefined) {
    const i = headers.findIndex((h, idx) => !used.has(idx) && /name/i.test(h));
    if (i >= 0) map.name = i;
  }
  return map;
}

/** A spreadsheet cell as text. Dates become YYYY-MM-DD; whole numbers lose ".0". */
export function cellText(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) {
    if (Number.isNaN(v.getTime())) return "";
    return `${v.getUTCFullYear()}-${String(v.getUTCMonth() + 1).padStart(2, "0")}-${String(v.getUTCDate()).padStart(2, "0")}`;
  }
  if (typeof v === "number") return Number.isFinite(v) ? String(v) : "";
  return String(v).trim();
}

/** Apply the column choices to the data rows (header row excluded). Row numbers match the sheet (header = 1). */
export function toImportRows(dataRows: unknown[][], map: ColumnMap): ImportRow[] {
  const out: ImportRow[] = [];
  dataRows.forEach((r, idx) => {
    const rec: ImportRow = { row: idx + 2 };
    let any = false;
    for (const f of IMPORT_FIELDS) {
      const col = map[f.key];
      if (col === undefined) continue;
      const t = cellText(r[col]);
      if (t) { rec[f.key] = t.slice(0, 200); any = true; }
    }
    if (any) out.push(rec);
  });
  return out;
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/**
 * Dates as Indian gyms write them: 05/01/2026 is 5 January (day first). Also 2026-01-05,
 * 5-Jan-2026, 5 January 2026, 05.01.26. Returns YYYY-MM-DD, or null if it can't be read.
 */
export function parseDate(input: string): string | null {
  const s = input.trim().toLowerCase().replace(/,/g, " ").replace(/\s+/g, " ");
  let y: number, m: number, d: number;
  let r: RegExpMatchArray | null;
  if ((r = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[t ].*)?$/))) [y, m, d] = [+r[1]!, +r[2]!, +r[3]!];
  else if ((r = s.match(/^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2}|\d{4})$/))) [d, m, y] = [+r[1]!, +r[2]!, +r[3]!];
  else if ((r = s.match(/^(\d{1,2})[ \-/]([a-z]{3,9})[ \-/](\d{2}|\d{4})$/))) {
    const mi = MONTHS.indexOf(r[2]!.slice(0, 3));
    if (mi < 0) return null;
    [d, m, y] = [+r[1]!, mi + 1, +r[3]!];
  } else return null;
  if (y < 100) y += 2000;
  if (m < 1 || m > 12 || d < 1 || d > 31 || y < 1990 || y > 2100) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCMonth() !== m - 1) return null; // 31/02
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export type ParsedType = { status: "enquiry" | "trial" | "active"; track: "pt" | null };

/** "PT", "Personal training", "Trial", "Enquiry", "Member", "Gym", "Monthly"... Blank means a member. */
export function parseType(input: string | undefined): ParsedType | null {
  const s = (input ?? "").trim().toLowerCase();
  if (!s) return { status: "active", track: null };
  if (/^pt\b|personal|p\.t\.?/.test(s)) return { status: "active", track: "pt" };
  if (/trial|demo|guest/.test(s)) return { status: "trial", track: null };
  if (/enquir|inquir|lead|prospect/.test(s)) return { status: "enquiry", track: null };
  if (/member|active|regular|gym|plan|month|quarter|annual|year|half|cardio|strength|general/.test(s)) return { status: "active", track: null };
  return null;
}

export const TEMPLATE_CSV = "Name,Phone,Type,Trainer,Joined on,Membership ends\nPriya Deshmukh,98220 41187,Member,Rahul,05/01/2026,04/01/2027\nKunal Joshi,97655 40812,PT,Sana,12/03/2026,11/03/2027\n";
