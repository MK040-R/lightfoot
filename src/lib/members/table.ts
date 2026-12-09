import { addDays } from "./dates";

/**
 * The Members table: one row per member, columns, sorting, searching and CSV export.
 * Pure, so it runs in the browser (instant sort and filter) and in unit tests.
 * Days are India calendar days as YYYY-MM-DD.
 */

export type MemberRow = {
  id: string;
  code: string; // IR-0042
  no: number;
  name: string;
  phone: string; // E.164
  status: string;
  trainerId: string | null;
  trainerName: string | null;
  joinedOn: string | null; // first membership start; created date for members added without one
  plan: string | null; // current membership plan
  pt: boolean; // has a running or booked PT package
  ptLeft: number | null; // PT sessions left
  endsOn: string | null; // membership covered until (counts renewals already bought)
  trialEndsOn: string | null;
  duePaise: number | null; // null when this viewer can't see money
  lastVisit: string | null;
  perWeek: number;
  streak: number; // weeks in a row with enough visits
  lastTest: string | null; // last completed movement test
  retestDue: string | null;
  nextSession: string | null; // next booked PT session, ISO instant
  workout: string | null; // current workout plan's name
};

export const COLUMNS = [
  { key: "code", label: "Member ID", short: "ID" },
  { key: "name", label: "Name" },
  { key: "phone", label: "Phone" },
  { key: "status", label: "Status" },
  { key: "joinedOn", label: "Joined" },
  { key: "plan", label: "Membership" },
  { key: "pt", label: "PT" },
  { key: "nextSession", label: "Next session" },
  { key: "workout", label: "Workout plan" },
  { key: "trainerName", label: "Trainer" },
  { key: "endsOn", label: "Ends" },
  { key: "duePaise", label: "Dues" },
  { key: "lastVisit", label: "Last visit" },
  { key: "perWeek", label: "Visits / week" },
  { key: "streak", label: "Streak" },
  { key: "lastTest", label: "Last assessment" },
  { key: "retestDue", label: "Re-test due" },
] as const;

export type ColumnKey = (typeof COLUMNS)[number]["key"];

/** Shown until the owner changes them. The rest are one tick away under Columns. */
export const DEFAULT_COLUMNS: ColumnKey[] = ["code", "name", "status", "joinedOn", "plan", "pt", "trainerName", "endsOn", "lastVisit", "lastTest"];
/** Trainers start with what they act on: sessions and plans, not join dates or trainer names. */
export const TRAINER_COLUMNS: ColumnKey[] = ["code", "name", "status", "pt", "nextSession", "workout", "endsOn", "lastVisit", "lastTest"];

export function defaultColumns(owner: boolean): ColumnKey[] {
  return owner ? DEFAULT_COLUMNS : TRAINER_COLUMNS;
}

/** Columns that can't be hidden: without them a row means nothing. */
export const FIXED_COLUMNS: ColumnKey[] = ["name"];

export type SortDir = "asc" | "desc";
export type Sort = { key: ColumnKey; dir: SortDir };

const STATUS_ORDER = ["at_risk", "trial", "active", "paused", "lapsed", "gone", "enquiry", "closed"];

function sortValue(r: MemberRow, key: ColumnKey): string | number | null {
  switch (key) {
    case "code": return r.no;
    case "status": return STATUS_ORDER.indexOf(r.status);
    case "pt": return r.pt ? 1 : 0;
    case "name": return r.name.toLowerCase();
    case "trainerName": return r.trainerName?.toLowerCase() ?? null;
    case "plan": return r.plan?.toLowerCase() ?? null;
    case "workout": return r.workout?.toLowerCase() ?? null;
    case "endsOn": return r.endsOn ?? r.trialEndsOn;
    default: return r[key];
  }
}

/** Sort a copy. Empty values always go last, whichever way; ties fall back to name. */
export function sortRows(rows: MemberRow[], sort: Sort): MemberRow[] {
  const sign = sort.dir === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    const va = sortValue(a, sort.key);
    const vb = sortValue(b, sort.key);
    const ea = va === null || va === undefined;
    const eb = vb === null || vb === undefined;
    if (ea !== eb) return ea ? 1 : -1;
    if (!ea && !eb && va !== vb) return (va! < vb! ? -1 : 1) * sign;
    return a.name.localeCompare(b.name);
  });
}

/** First click on a column: dates and numbers that mean "needs attention" sort the useful way round. */
export function firstDir(key: ColumnKey): SortDir {
  return ["duePaise", "perWeek", "streak", "joinedOn", "lastVisit", "lastTest"].includes(key) ? "desc" : "asc";
}

/** Search by name, phone digits or member ID ("IR-0042", "0042" or "42"). */
export function matches(r: MemberRow, q: string): boolean {
  const s = q.trim().toLowerCase();
  if (!s) return true;
  if (r.name.toLowerCase().includes(s)) return true;
  if (r.code.toLowerCase() === s || r.code.toLowerCase().replace("-", "") === s.replace(/[\s-]/g, "")) return true;
  const digits = s.replace(/\D/g, "");
  if (digits && digits === s.replace(/[\s-]/g, "") && Number(digits) === r.no) return true;
  return digits.length >= 3 && r.phone.includes(digits);
}

/** Membership ends within this many days (or has ended): shown in amber. Matches the at-risk rule. */
export const ENDING_SOON_DAYS = 7;

export function endingSoon(r: MemberRow, today: string): boolean {
  const end = r.endsOn ?? r.trialEndsOn;
  return !!end && end <= addDays(today, ENDING_SOON_DAYS);
}

export function retestOverdue(r: MemberRow, today: string): boolean {
  return !!r.retestDue && r.retestDue < today;
}

/** CSV, Excel-friendly: BOM so ₹ and names in Indian scripts open right; every cell quoted. */
export function toCsv(rows: MemberRow[], columns: ColumnKey[], label: (r: MemberRow, key: ColumnKey) => string): string {
  const head = columns.map((k) => COLUMNS.find((c) => c.key === k)!.label);
  const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
  // A leading = + - @ makes Excel run the cell as a formula; prefix with ' to keep it text.
  const safe = (v: string) => (/^[=+\-@]/.test(v) && !/^-?\d/.test(v) ? `'${v}` : v);
  const lines = [head.map(esc).join(","), ...rows.map((r) => columns.map((k) => esc(safe(label(r, k)))).join(","))];
  return "﻿" + lines.join("\r\n") + "\r\n";
}
