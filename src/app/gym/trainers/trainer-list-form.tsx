"use client";
import { useState, useTransition } from "react";
import { Check, ClipboardPaste, Copy, FileSpreadsheet, MessageCircle, Plus, Trash2, Users } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { parseCsv } from "@/lib/import/parse";
import {
  EMPTY_TRAINER, MAX_TRAINER_ROWS, draftProblems, trainerLoginText, trainersFromGrid, trainersFromText, type TrainerDraft,
} from "@/lib/import/trainers";
import type { TrainerImportResult } from "@/lib/gym-setup/trainers";
import { importTrainersAction } from "./actions";

const COLS: { key: keyof TrainerDraft; label: string; placeholder: string; mode?: "email" | "tel" | "numeric" }[] = [
  { key: "name", label: "Name", placeholder: "Rohit Kale" },
  { key: "email", label: "Email (their login)", placeholder: "rohit@gmail.com", mode: "email" },
  { key: "phone", label: "Mobile (for WhatsApp)", placeholder: "98765 43210", mode: "tel" },
  { key: "specialities", label: "Specialities", placeholder: "Strength, fat loss" },
  { key: "ptPrice", label: "PT ₹ / session", placeholder: "800", mode: "numeric" },
];

const blank = () => [{ ...EMPTY_TRAINER }, { ...EMPTY_TRAINER }, { ...EMPTY_TRAINER }];
const isEmpty = (d: TrainerDraft) => !Object.values(d).some((v) => v.trim());

async function gridFromFile(file: File): Promise<unknown[][]> {
  const name = file.name.toLowerCase();
  if (name.endsWith(".xlsx")) {
    const { readSheet } = await import("read-excel-file/browser");
    return (await readSheet(file)) as unknown[][];
  }
  if (name.endsWith(".csv") || name.endsWith(".txt") || file.type === "text/csv") return parseCsv(await file.text());
  throw new Error("Choose an Excel (.xlsx) or CSV file. Old .xls files: Save As .xlsx first.");
}

/** Add the whole team in one go: type, paste from Excel, or upload. Each trainer gets their own login. */
export function TrainerListForm({ gymName }: { gymName: string }) {
  const [rows, setRows] = useState<TrainerDraft[]>(blank);
  const [tried, setTried] = useState(false);
  const [paste, setPaste] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<TrainerImportResult[] | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const filled = rows.filter((r) => !isEmpty(r));
  const problems = filled.map(draftProblems);
  const bad = problems.filter((p) => Object.keys(p).length).length;

  const load = (drafts: TrainerDraft[]) => {
    if (!drafts.length) return setError("Couldn't find any trainers in that. Each line needs at least a name or an email.");
    setError(null);
    setRows((cur) => [...cur.filter((r) => !isEmpty(r)), ...drafts].slice(0, MAX_TRAINER_ROWS));
  };
  const set = (i: number, k: keyof TrainerDraft, v: string) => setRows((cur) => cur.map((r, j) => (j === i ? { ...r, [k]: v } : r)));

  const submit = () => {
    setTried(true);
    if (!filled.length || bad) return;
    setError(null);
    start(async () => {
      const res = await importTrainersAction(filled);
      if (!res.ok) return setError(res.error);
      setResults(res.results);
      const failed = new Set(res.results.filter((r) => !r.ok).map((r) => r.email));
      const left = filled.filter((r) => failed.has(r.email.trim().toLowerCase()));
      setRows(left.length ? left : blank());
      setTried(false);
    });
  };

  const origin = typeof window === "undefined" ? "" : window.location.origin;
  const copy = async (key: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopied(key);
  };

  return (
    <div className="grid gap-3">
      {results && (
        <Card>
          <div className="flex items-center gap-2 font-semibold"><Check className="size-4 text-good" /> {results.filter((r) => r.ok).length} trainer logins made</div>
          <p className="text-sm text-muted-foreground">Send each trainer their login now. Passwords are shown only here, once; you can set a new one from their page later.</p>
          <ul className="divide-y" aria-label="New trainer logins">
            {results.map((r) => {
              if (!r.ok) return <li key={r.email} className="py-2 text-sm"><b>{r.name || r.email}</b>: <span className="text-bad">{r.error}</span> (still in the list below)</li>;
              const text = trainerLoginText(r, gymName, origin);
              return (
                <li key={r.email} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold">{r.name}</div>
                    <div className="truncate text-xs text-muted-foreground">{r.email}{r.password ? <> · password <code className="rounded bg-muted px-1 font-mono text-foreground">{r.password}</code></> : " · already had a Lightfoot login"}</div>
                  </div>
                  {r.phone && (
                    <Button asChild size="sm">
                      <a href={`https://wa.me/${r.phone.replace(/^\+/, "")}?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer"><MessageCircle /> WhatsApp</a>
                    </Button>
                  )}
                  <Button size="sm" variant="outline" onClick={() => copy(r.email, text)}>{copied === r.email ? <Check /> : <Copy />} {copied === r.email ? "Copied" : "Copy"}</Button>
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      <Card>
        <div>
          <div className="flex items-center gap-2 font-semibold"><Users className="size-4 text-brand" /> Add your whole team</div>
          <p className="text-sm text-muted-foreground">Type them in, or copy the rows from your Excel sheet and paste. Each trainer gets their own login and a password we make for them.</p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => setPaste(paste === null ? "" : null)}><ClipboardPaste /> Paste from Excel</Button>
          <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border bg-card px-3 text-sm font-semibold hover:bg-muted has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/50">
            <FileSpreadsheet className="size-4" /> Upload a sheet
            <input
              type="file" className="sr-only" accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (!f) return;
                try { load(trainersFromGrid(await gridFromFile(f))); } catch (err) { setError(err instanceof Error ? err.message : "Couldn't read that file."); }
              }}
            />
          </label>
        </div>

        {paste !== null && (
          <div className="grid gap-2 rounded-xl bg-muted/50 p-3">
            <label htmlFor="tr-paste" className="text-sm font-semibold">Paste the rows here</label>
            <textarea
              id="tr-paste" rows={4} value={paste} onChange={(e) => setPaste(e.target.value)} autoFocus
              className="w-full rounded-lg border border-input bg-card px-3 py-2 font-mono text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/40"
              placeholder={"Rohit Kale\trohit@gmail.com\t98765 43210\tStrength\t800\nAditi Joshi\taditi@gmail.com\t91234 56789\tYoga"}
            />
            <p className="text-xs text-muted-foreground">Any column order works. A header row (Name, Email, Mobile…) helps but isn&apos;t needed.</p>
            <div className="flex gap-2">
              <Button size="sm" onClick={() => { load(trainersFromText(paste)); setPaste(null); }} disabled={!paste.trim()}>Add to the list</Button>
              <Button size="sm" variant="ghost" onClick={() => setPaste(null)}>Cancel</Button>
            </div>
          </div>
        )}

        <div className="grid gap-2">
          <div className="hidden gap-2 px-1 text-xs font-semibold text-muted-foreground lg:grid lg:grid-cols-[1.1fr_1.4fr_1.1fr_1.1fr_0.7fr_2rem]">
            {COLS.map((c) => <span key={c.key}>{c.label}</span>)}
            <span />
          </div>
          {rows.map((r, i) => {
            const p = isEmpty(r) ? {} : draftProblems(r);
            return (
              <div key={i} className="grid grid-cols-2 gap-2 rounded-xl border p-2 lg:grid-cols-[1.1fr_1.4fr_1.1fr_1.1fr_0.7fr_2rem] lg:border-0 lg:p-0">
                {COLS.map((c) => {
                  const err = (tried || r[c.key]) && p[c.key];
                  return (
                    <div key={c.key} className={cn("grid gap-0.5", (c.key === "name" || c.key === "email") && "col-span-2 lg:col-span-1")}>
                      <label htmlFor={`tr-${i}-${c.key}`} className="text-xs font-semibold text-muted-foreground lg:sr-only">{c.label}</label>
                      <input
                        id={`tr-${i}-${c.key}`} value={r[c.key]} placeholder={i === 0 ? c.placeholder : ""} inputMode={c.mode} autoComplete="off"
                        type={c.mode === "email" ? "email" : "text"} aria-invalid={Boolean(err)}
                        onChange={(e) => set(i, c.key, e.target.value)}
                        className="h-9 w-full min-w-0 rounded-lg border border-input bg-card px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/40 aria-invalid:border-bad"
                      />
                      {err && <span className="text-xs font-medium text-bad">{p[c.key]}</span>}
                    </div>
                  );
                })}
                <Button
                  variant="ghost" size="icon" className="col-span-2 justify-self-end lg:col-span-1 lg:self-start" aria-label={`Remove row ${i + 1}`}
                  onClick={() => setRows((cur) => (cur.length > 1 ? cur.filter((_, j) => j !== i) : blank()))}
                >
                  <Trash2 />
                </Button>
              </div>
            );
          })}
          <Button variant="ghost" size="sm" className="justify-self-start" onClick={() => setRows((cur) => [...cur, { ...EMPTY_TRAINER }].slice(0, MAX_TRAINER_ROWS))}>
            <Plus /> Add a row
          </Button>
        </div>

        {error && <Alert variant="bad">{error}</Alert>}
        {tried && bad > 0 && <Alert variant="bad">Fix the {bad === 1 ? "row" : `${bad} rows`} marked in red first.</Alert>}
        <div className="flex justify-end">
          <Button onClick={submit} disabled={pending || !filled.length}>
            {pending ? "Making logins…" : filled.length ? `Add ${filled.length} trainer${filled.length === 1 ? "" : "s"}` : "Add trainers"}
          </Button>
        </div>
      </Card>
    </div>
  );
}
