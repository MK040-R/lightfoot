import "server-only";
import { z } from "zod";
import { can, type Actor } from "@/lib/access";
import type { GymDb } from "@/lib/db/scoped";
import { recordEvent } from "@/lib/events";
import { normalizeIndianPhone } from "@/lib/auth/phone";
import { MAX_IMPORT_ROWS, parseDate, parseType, type ImportRow } from "./parse";

export class ImportError extends Error {}

const rowSchema = z.object({
  row: z.number().int().min(1),
  name: z.string().max(200).optional(),
  phone: z.string().max(200).optional(),
  status: z.string().max(200).optional(),
  trainer: z.string().max(200).optional(),
  joined: z.string().max(200).optional(),
  endsOn: z.string().max(200).optional(),
});
const rowsSchema = z.array(rowSchema).max(MAX_IMPORT_ROWS, `At most ${MAX_IMPORT_ROWS} rows at a time. Split the file.`);

export type ReadyRow = {
  row: number; name: string; phone: string; status: "enquiry" | "trial" | "active" | "lapsed"; track: "pt" | null;
  trainerId: string | null; trainerName: string | null; joined: string | null; endsOn: string | null; notes: string[];
};
export type SkippedRow = { row: number; name?: string; reason: string };
export type ImportCheck = { ready: ReadyRow[]; alreadyHere: SkippedRow[]; problems: SkippedRow[] };

type Ctx = { actor: Actor; db: GymDb };

/** Today's date in India as YYYY-MM-DD (time is stored in UTC, dates are India dates). */
const indiaDate = (d: Date) => new Date(d.getTime() + 330 * 60_000).toISOString().slice(0, 10);

function titleCase(s: string) {
  return s.replace(/\s+/g, " ").trim().replace(/\b([a-z])/g, (c) => c.toUpperCase());
}

/** Check every row against the gym without writing anything. */
export async function checkImport(ctx: Ctx, input: unknown, today = new Date()): Promise<ImportCheck> {
  if (!can(ctx.actor, "members.import")) throw new ImportError("Only the owner can import members");
  const parsed = rowsSchema.safeParse(input);
  if (!parsed.success) throw new ImportError(parsed.error.issues[0]?.message ?? "Rows could not be read");
  const rows: ImportRow[] = parsed.data;

  const [trainers, existing] = await Promise.all([
    ctx.db.staff.findMany({ where: { role: "trainer", active: true }, select: { id: true, name: true } }),
    ctx.db.member.findMany({ select: { phone: true } }),
  ]);
  const existingPhones = new Set(existing.map((m) => m.phone));
  const findTrainer = (raw: string) => {
    const q = raw.trim().toLowerCase();
    const exact = trainers.filter((t) => t.name.toLowerCase() === q);
    if (exact.length === 1) return exact[0]!;
    const first = trainers.filter((t) => t.name.toLowerCase().split(/\s+/)[0] === q.split(/\s+/)[0]);
    return first.length === 1 ? first[0]! : null;
  };
  const todayKey = indiaDate(today);

  const ready: ReadyRow[] = [];
  const alreadyHere: SkippedRow[] = [];
  const problems: SkippedRow[] = [];
  const seen = new Map<string, number>();

  for (const r of rows) {
    const name = r.name ? titleCase(r.name) : "";
    if (name.length < 2) { problems.push({ row: r.row, reason: "No name" }); continue; }
    if (!r.phone) { problems.push({ row: r.row, name, reason: "No phone number" }); continue; }
    const phone = normalizeIndianPhone(r.phone);
    if (!phone) { problems.push({ row: r.row, name, reason: `"${r.phone}" isn't a 10-digit Indian mobile number` }); continue; }
    if (existingPhones.has(phone)) { alreadyHere.push({ row: r.row, name, reason: "Phone number is already in the app" }); continue; }
    const dup = seen.get(phone);
    if (dup) { problems.push({ row: r.row, name, reason: `Same phone number as row ${dup}` }); continue; }

    const type = parseType(r.status);
    if (!type) { problems.push({ row: r.row, name, reason: `Type "${r.status}" not recognised. Use Member, PT, Trial or Enquiry.` }); continue; }

    const notes: string[] = [];
    let joined: string | null = null;
    if (r.joined) {
      joined = parseDate(r.joined);
      if (!joined) notes.push(`Joined date "${r.joined}" not readable, left blank`);
      else if (joined > todayKey) { notes.push("Joined date is in the future, left blank"); joined = null; }
    }
    let endsOn: string | null = null;
    if (r.endsOn) {
      endsOn = parseDate(r.endsOn);
      if (!endsOn) notes.push(`End date "${r.endsOn}" not readable, left blank`);
    }
    let trainerId: string | null = null;
    let trainerName: string | null = null;
    if (r.trainer) {
      const t = findTrainer(r.trainer);
      if (t) { trainerId = t.id; trainerName = t.name; } else notes.push(`No trainer called "${r.trainer}", left unassigned`);
    }
    let status: ReadyRow["status"] = type.status;
    if (status === "active" && endsOn && endsOn < todayKey) status = "lapsed";

    seen.set(phone, r.row);
    ready.push({ row: r.row, name, phone, status, track: type.track, trainerId, trainerName, joined, endsOn, notes });
  }
  return { ready, alreadyHere, problems };
}

/** Re-check and import. Rows with problems are skipped, never half-imported. */
export async function importMembers(ctx: Ctx, input: unknown, today = new Date()) {
  const check = await checkImport(ctx, input, today);
  const { ready } = check;
  const todayKey = indiaDate(today);
  let created: { id: string; phone: string }[] = [];
  if (ready.length) {
    created = await ctx.db.member.createManyAndReturn({
      data: ready.map((r) => ({
        gymId: ctx.actor.gymId,
        name: r.name,
        phone: r.phone,
        status: r.status,
        track: r.track,
        trainerId: r.trainerId,
        source: "import",
        ...(r.joined ? { createdAt: new Date(`${r.joined}T00:00:00+05:30`) } : {}),
      })),
      skipDuplicates: true, // someone added the same phone between check and import
      select: { id: true, phone: true },
    });
    const idByPhone = new Map(created.map((m) => [m.phone, m.id]));
    const subs = ready
      .filter((r) => r.endsOn && idByPhone.has(r.phone))
      .map((r) => ({
        gymId: ctx.actor.gymId,
        memberId: idByPhone.get(r.phone)!,
        startsOn: new Date(`${r.joined && r.joined <= r.endsOn! ? r.joined : [todayKey, r.endsOn!].sort()[0]}T00:00:00Z`),
        endsOn: new Date(`${r.endsOn}T00:00:00Z`),
        status: (r.endsOn! < todayKey ? "ended" : "active") as "ended" | "active",
      }));
    if (subs.length) await ctx.db.subscription.createMany({ data: subs });
  }
  await recordEvent(ctx.db, ctx.actor.gymId, {
    type: "members.imported",
    subjectType: "gym",
    subjectId: ctx.actor.gymId,
    actorId: ctx.actor.userId,
    data: { created: created.length, alreadyHere: check.alreadyHere.length + (ready.length - created.length), problems: check.problems.length },
  });
  return { created: created.length, alreadyHere: check.alreadyHere.length + (ready.length - created.length), problems: check.problems };
}
