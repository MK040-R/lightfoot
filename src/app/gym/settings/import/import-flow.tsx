"use client";
import { useState, useTransition } from "react";
import Link from "next/link";
import { Download, FileSpreadsheet, RotateCcw } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { IMPORT_FIELDS, MAX_IMPORT_ROWS, TEMPLATE_CSV, guessColumns, parseCsv, toImportRows, type ColumnMap, type ImportField, type ImportRow } from "@/lib/import/parse";
import type { ImportCheck } from "@/lib/import/members";
import { checkImportAction, importMembersAction } from "./actions";

type Sheet = { fileName: string; headers: string[]; rows: unknown[][] };
type Step =
  | { at: "pick" }
  | { at: "match"; sheet: Sheet; map: ColumnMap }
  | { at: "preview"; sheet: Sheet; map: ColumnMap; rows: ImportRow[]; check: ImportCheck }
  | { at: "done"; created: number; alreadyHere: number; problems: number };

const showDate = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

const TYPE_LABEL = { active: "Member", trial: "Trial", enquiry: "Enquiry", lapsed: "Lapsed" } as const;

async function readFile(file: File): Promise<Sheet> {
  const name = file.name.toLowerCase();
  let grid: unknown[][];
  if (name.endsWith(".csv") || name.endsWith(".txt") || file.type === "text/csv") {
    grid = parseCsv(await file.text());
  } else if (name.endsWith(".xlsx")) {
    const { readSheet } = await import("read-excel-file/browser");
    grid = (await readSheet(file)) as unknown[][];
  } else if (name.endsWith(".xls")) {
    throw new Error("This is an old Excel file (.xls). Open it in Excel and use File > Save As > Excel Workbook (.xlsx), or CSV.");
  } else {
    throw new Error("Choose an Excel (.xlsx) or CSV file.");
  }
  grid = grid.filter((r) => r.some((c) => c !== null && c !== undefined && String(c).trim() !== ""));
  if (grid.length < 2) throw new Error("The sheet needs a header row and at least one member.");
  const headers = grid[0]!.map((h, i) => (h === null || h === undefined || String(h).trim() === "" ? `Column ${i + 1}` : String(h).trim()));
  return { fileName: file.name, headers, rows: grid.slice(1) };
}

function downloadTemplate() {
  const url = URL.createObjectURL(new Blob([TEMPLATE_CSV], { type: "text/csv" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: "lightfoot-members-template.csv" });
  a.click();
  URL.revokeObjectURL(url);
}

export function ImportFlow({ trainerNames }: { trainerNames: string[] }) {
  const [step, setStep] = useState<Step>({ at: "pick" });
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const onFile = (file: File | undefined) => {
    if (!file) return;
    setError(null);
    start(async () => {
      try {
        const sheet = await readFile(file);
        if (sheet.rows.length > MAX_IMPORT_ROWS) throw new Error(`That's ${sheet.rows.length} rows. Import at most ${MAX_IMPORT_ROWS} at a time: split the file.`);
        setStep({ at: "match", sheet, map: guessColumns(sheet.headers) });
      } catch (e) {
        setError(e instanceof Error ? e.message : "Couldn't read that file.");
      }
    });
  };

  if (step.at === "pick") {
    return (
      <Card className="items-start">
        <div>
          <div className="font-semibold">Bring in your existing members</div>
          <p className="text-sm text-muted-foreground">
            Upload the Excel sheet or CSV you already keep. You&apos;ll match the columns and see what will happen before anything is added. Members already in the app (same phone number) are skipped, so it&apos;s safe to run again.
          </p>
        </div>
        <ul className="list-disc pl-5 text-sm text-muted-foreground">
          <li>Needed: name and mobile number.</li>
          <li>Optional: type (member, PT, trial, enquiry), trainer, joining date, membership end date.</li>
          <li>Dates are read day first, the Indian way: 05/01/2026 is 5 January.</li>
        </ul>
        <div className="flex flex-wrap gap-2">
          <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-brand-strong has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/50">
            <FileSpreadsheet className="size-4" /> {pending ? "Reading…" : "Choose Excel or CSV file"}
            <input type="file" className="sr-only" accept=".xlsx,.xls,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={(e) => onFile(e.target.files?.[0])} disabled={pending} />
          </label>
          <Button variant="outline" size="lg" onClick={downloadTemplate}>
            <Download /> Download a template
          </Button>
        </div>
        {error && <Alert variant="bad">{error}</Alert>}
      </Card>
    );
  }

  if (step.at === "match") {
    const { sheet, map } = step;
    const missing = IMPORT_FIELDS.filter((f) => f.required && map[f.key] === undefined);
    const setCol = (key: ImportField, v: string) => {
      const next: ColumnMap = { ...map };
      if (v === "") delete next[key];
      else {
        const idx = Number(v);
        for (const k of Object.keys(next) as ImportField[]) if (next[k] === idx) delete next[k];
        next[key] = idx;
      }
      setStep({ ...step, map: next });
    };
    const sample = sheet.rows.slice(0, 3);
    const check = () => {
      setError(null);
      const rows = toImportRows(sheet.rows, map);
      start(async () => {
        const res = await checkImportAction(rows);
        if (!res.ok) return setError(res.error);
        setStep({ at: "preview", sheet, map, rows, check: res.check });
      });
    };
    return (
      <Card>
        <div>
          <div className="font-semibold">Match columns</div>
          <p className="text-sm text-muted-foreground">{sheet.fileName}, {sheet.rows.length} rows. We&apos;ve guessed; change anything that&apos;s wrong.</p>
        </div>
        <ul className="divide-y">
          {IMPORT_FIELDS.map((f) => {
            const col = map[f.key];
            return (
              <li key={f.key} className="grid gap-2 py-2.5 sm:grid-cols-[180px_220px_1fr] sm:items-center">
                <div>
                  <label htmlFor={`col-${f.key}`} className="text-sm font-semibold">{f.label}{f.required && <span className="text-bad"> *</span>}</label>
                  <div className="text-xs text-muted-foreground">{f.hint}</div>
                </div>
                <select id={`col-${f.key}`} className="h-10 rounded-lg border border-input bg-card px-2 text-sm" value={col ?? ""} onChange={(e) => setCol(f.key, e.target.value)}>
                  <option value="">{f.required ? "Choose a column" : "Not in my sheet"}</option>
                  {sheet.headers.map((h, i) => <option key={i} value={i}>{h}</option>)}
                </select>
                <div className="truncate text-xs text-muted-foreground">
                  {col !== undefined ? sample.map((r) => String(r[col] instanceof Date ? (r[col] as Date).toISOString().slice(0, 10) : (r[col] ?? ""))).filter(Boolean).join(" · ") || "(empty)" : ""}
                </div>
              </li>
            );
          })}
        </ul>
        {map.trainer !== undefined && (
          <p className="text-xs text-muted-foreground">
            {trainerNames.length ? `Trainer names are matched to: ${trainerNames.join(", ")}.` : "No trainers added yet, so everyone will come in unassigned. Add trainers first if you want them matched."}
          </p>
        )}
        {error && <Alert variant="bad">{error}</Alert>}
        <div className="flex flex-wrap justify-between gap-2">
          <Button variant="outline" onClick={() => setStep({ at: "pick" })}><RotateCcw /> Choose another file</Button>
          <Button disabled={missing.length > 0 || pending} onClick={check}>
            {pending ? "Checking…" : missing.length ? `Choose the ${missing.map((m) => m.label.toLowerCase()).join(" and ")} column` : "Check rows"}
          </Button>
        </div>
      </Card>
    );
  }

  if (step.at === "preview") {
    const { check, rows, sheet, map } = step;
    const withNotes = check.ready.filter((r) => r.notes.length);
    const doImport = () => {
      setError(null);
      start(async () => {
        const res = await importMembersAction(rows);
        if (!res.ok) return setError(res.error);
        setStep({ at: "done", created: res.result.created, alreadyHere: res.result.alreadyHere, problems: res.result.problems.length });
      });
    };
    return (
      <div className="grid gap-3">
        <Card>
          <div className="font-semibold">Ready to import</div>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-good-soft p-3"><div className="text-2xl font-semibold tabular-nums text-good">{check.ready.length}</div><div className="text-xs">will be added</div></div>
            <div className="rounded-xl bg-muted p-3"><div className="text-2xl font-semibold tabular-nums">{check.alreadyHere.length}</div><div className="text-xs">already in the app</div></div>
            <div className="rounded-xl bg-bad-soft p-3"><div className="text-2xl font-semibold tabular-nums text-bad">{check.problems.length}</div><div className="text-xs">can&apos;t be read</div></div>
          </div>
          {check.ready.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-xs text-muted-foreground">
                  <tr><th className="py-1.5 pr-3 font-semibold">Row</th><th className="pr-3 font-semibold">Name</th><th className="pr-3 font-semibold">Phone</th><th className="pr-3 font-semibold">Type</th><th className="pr-3 font-semibold">Trainer</th><th className="font-semibold">Ends</th></tr>
                </thead>
                <tbody className="divide-y">
                  {check.ready.slice(0, 8).map((r) => (
                    <tr key={r.row}>
                      <td className="py-1.5 pr-3 tabular-nums text-muted-foreground">{r.row}</td>
                      <td className="pr-3 font-medium">{r.name}</td>
                      <td className="pr-3 tabular-nums">{r.phone.replace(/^\+91(\d{5})(\d{5})$/, "$1 $2")}</td>
                      <td className="pr-3"><Badge variant={r.status === "lapsed" ? "bad" : r.track === "pt" ? "good" : "outline"}>{r.track === "pt" ? "PT" : TYPE_LABEL[r.status]}</Badge></td>
                      <td className="pr-3">{r.trainerName ?? <span className="text-muted-foreground">None</span>}</td>
                      <td className="tabular-nums">{r.endsOn ? showDate(r.endsOn) : <span className="text-muted-foreground">-</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {check.ready.length > 8 && <p className="mt-1 text-xs text-muted-foreground">Showing 8 of {check.ready.length}.</p>}
            </div>
          )}
          <p className="text-xs text-muted-foreground">Members whose end date has passed come in as Lapsed. Imported members have no login yet; they get one when they sign up or a trainer sets a password.</p>
        </Card>

        {check.problems.length > 0 && (
          <Card>
            <div className="font-semibold">Rows that will be skipped</div>
            <p className="text-sm text-muted-foreground">Fix these in your sheet and import it again later; rows already added are skipped automatically.</p>
            <ul className="max-h-64 divide-y overflow-auto text-sm" aria-label="Rows with problems">
              {check.problems.map((p) => <li key={p.row} className="py-1.5"><span className="tabular-nums text-muted-foreground">Row {p.row}</span>{p.name ? ` · ${p.name}` : ""}: {p.reason}</li>)}
            </ul>
          </Card>
        )}
        {withNotes.length > 0 && (
          <Card>
            <div className="font-semibold">Added with a note</div>
            <ul className="max-h-48 divide-y overflow-auto text-sm">
              {withNotes.map((r) => <li key={r.row} className="py-1.5"><span className="tabular-nums text-muted-foreground">Row {r.row}</span> · {r.name}: {r.notes.join("; ")}</li>)}
            </ul>
          </Card>
        )}
        {error && <Alert variant="bad">{error}</Alert>}
        <div className="flex flex-wrap justify-between gap-2">
          <Button variant="outline" onClick={() => setStep({ at: "match", sheet, map })}>Back to columns</Button>
          <Button size="lg" disabled={!check.ready.length || pending} onClick={doImport}>
            {pending ? "Importing…" : check.ready.length ? `Import ${check.ready.length} member${check.ready.length === 1 ? "" : "s"}` : "Nothing to import"}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <Card className="items-start">
      <Alert variant="good">
        <span><b>{step.created} member{step.created === 1 ? "" : "s"} imported.</b>{step.alreadyHere ? ` ${step.alreadyHere} already in the app were skipped.` : ""}{step.problems ? ` ${step.problems} rows couldn't be read.` : ""}</span>
      </Alert>
      <div className="flex flex-wrap gap-2">
        <Button asChild><Link href="/gym/members">See members</Link></Button>
        <Button variant="outline" onClick={() => setStep({ at: "pick" })}>Import another file</Button>
      </div>
    </Card>
  );
}
