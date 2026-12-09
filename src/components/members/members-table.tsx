"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, Check, Columns3, Download, MessageCircle, Search, UserRoundCog, X } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { assignTrainerAction } from "@/app/gym/members/actions";
import { rupees } from "@/lib/memberships/money";
import { dateOnly, showDate } from "@/lib/members/dates";
import { formatPhone } from "@/lib/members/format";
import { STATUS_LABEL, STATUS_VARIANT } from "@/lib/members/options";
import {
  COLUMNS, FIXED_COLUMNS, defaultColumns, endingSoon, firstDir, matches, retestOverdue, sortRows, toCsv,
  type ColumnKey, type MemberRow, type Sort,
} from "@/lib/members/table";
import { firstName, waLink } from "@/lib/members/whatsapp";
import { cn } from "@/lib/utils";
import { Select } from "./fields";

const STORE_KEY = "lf.members.columns.v1";
const STORE_EVENT = "lf-members-columns";

// Column choice is kept per browser. Read through a store so the server render (defaults) matches.
function subscribeCols(cb: () => void) {
  window.addEventListener("storage", cb);
  window.addEventListener(STORE_EVENT, cb);
  return () => { window.removeEventListener("storage", cb); window.removeEventListener(STORE_EVENT, cb); };
}
function readCols(): string | null {
  try { return localStorage.getItem(STORE_KEY); } catch { return null; }
}
function parseCols(raw: string | null, owner: boolean): ColumnKey[] {
  try {
    const saved = JSON.parse(raw ?? "null");
    if (Array.isArray(saved)) return saved.filter((k): k is ColumnKey => COLUMNS.some((c) => c.key === k));
  } catch { /* a bad value: use the defaults */ }
  return defaultColumns(owner);
}
const DAY_MS = 86_400_000;

/** Chips, in the order an owner works through them. Empty ones are hidden. */
const CHIPS = [
  ["all", "All"], ["active", "Members"], ["trial", "Trials"], ["at_risk", "At risk"], ["paused", "Paused"],
  ["lapsed", "Lapsed"], ["gone", "Gone"], ["enquiry", "Enquiries"],
] as const;

const day = (d: string) => showDate(dateOnly(d));
const time = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
const dayOfInstant = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" });
/** "Today 6:00 pm", "Tomorrow 7:00 am", "11 Dec 7:00 am". */
function when(iso: string, today: string): string {
  const d = new Date(iso);
  const dd = dayOfInstant.format(d);
  const tomorrow = new Date(Date.parse(today) + DAY_MS).toISOString().slice(0, 10);
  return `${dd === today ? "Today" : dd === tomorrow ? "Tomorrow" : showDate(dateOnly(dd))} ${time.format(d)}`;
}
const ago = (d: string, today: string) => {
  const n = Math.round((Date.parse(today) - Date.parse(d)) / DAY_MS);
  return n <= 0 ? "Today" : n === 1 ? "Yesterday" : `${n} days ago`;
};

type Props = {
  rows: MemberRow[];
  today: string;
  owner: boolean;
  showMoney: boolean;
  trainers: { id: string; name: string }[];
  gymName: string;
  initial: { q?: string; status?: string; trainer?: string };
};

export function MembersTable({ rows, today, owner, showMoney, trainers, gymName, initial }: Props) {
  const router = useRouter();
  const [q, setQ] = useState(initial.q ?? "");
  const [status, setStatus] = useState(initial.status ?? "all");
  const [trainer, setTrainer] = useState(initial.trainer ?? "");
  const [sort, setSort] = useState<Sort>({ key: "name", dir: "asc" });
  const savedCols = useSyncExternalStore(subscribeCols, readCols, () => null);
  const cols = useMemo(() => parseCols(savedCols, owner), [savedCols, owner]);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [waOpen, setWaOpen] = useState(false);

  const allowed = useMemo(
    () => COLUMNS.filter((c) => (c.key !== "duePaise" || showMoney) && (c.key !== "trainerName" || owner)).map((c) => c.key),
    [showMoney, owner],
  );
  const visible = allowed.filter((k) => cols.includes(k) || FIXED_COLUMNS.includes(k));

  const saveCols = (next: ColumnKey[]) => {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(next)); } catch { /* private mode */ }
    window.dispatchEvent(new Event(STORE_EVENT));
  };

  // Keep the URL in step, so Back and shared links land on the same view.
  useEffect(() => {
    const p = new URLSearchParams();
    if (q.trim()) p.set("q", q.trim());
    if (status !== "all") p.set("status", status);
    if (trainer) p.set("trainer", trainer);
    const s = p.toString();
    window.history.replaceState(null, "", s ? `?${s}` : window.location.pathname);
  }, [q, status, trainer]);

  // Rows that pass search and trainer; chip counts come from these.
  const base = useMemo(() => rows.filter((r) => matches(r, q) && (!trainer || (trainer === "none" ? !r.trainerId : r.trainerId === trainer))), [rows, q, trainer]);
  const counts = useMemo(() => {
    const c: Record<string, number> = { all: base.length };
    for (const r of base) c[r.status] = (c[r.status] ?? 0) + 1;
    return c;
  }, [base]);
  const shown = useMemo(() => sortRows(status === "all" ? base : base.filter((r) => r.status === status), sort), [base, status, sort]);

  // Selection only counts rows still on screen.
  const pickedRows = shown.filter((r) => picked.has(r.id));
  const allPicked = shown.length > 0 && pickedRows.length === shown.length;
  const headBox = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (headBox.current) headBox.current.indeterminate = pickedRows.length > 0 && !allPicked;
  }, [pickedRows.length, allPicked]);

  const toggle = (id: string) => setPicked((s) => {
    const n = new Set(s);
    if (n.has(id)) n.delete(id); else n.add(id);
    return n;
  });
  const toggleAll = () => setPicked(allPicked ? new Set() : new Set(shown.map((r) => r.id)));
  const clickSort = (key: ColumnKey) => setSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: firstDir(key) }));

  const open = (e: React.MouseEvent, id: string) => {
    if ((e.target as HTMLElement).closest("a,button,input,label,select")) return;
    if (window.getSelection()?.toString()) return; // selecting text to copy, not opening
    router.push(`/gym/members/${id}`);
  };

  const exportCsv = () => {
    const out = pickedRows.length ? pickedRows : shown;
    const csv = toCsv(out, visible, csvCell);
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: `members-${today}.csv` });
    a.click();
    URL.revokeObjectURL(url);
  };

  const chips = CHIPS.filter(([k]) => k === "all" || k === status || counts[k]);
  const filtered = !!q.trim() || !!trainer || status !== "all";

  return (
    <div className="grid gap-3">
      {/* Find */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-52 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            type="search" value={q} onChange={(e) => setQ(e.target.value)}
            placeholder="Name, phone or member ID" aria-label="Search members" className="pl-9"
          />
        </div>
        {owner && trainers.length > 0 && (
          <Select value={trainer} onChange={(e) => setTrainer(e.target.value)} aria-label="Trainer" className="w-auto">
            <option value="">All trainers</option>
            {trainers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            <option value="none">No trainer</option>
          </Select>
        )}
        <ColumnPicker defaults={defaultColumns(owner)} allowed={allowed} visible={visible} onChange={saveCols} />
        <Button variant="outline" onClick={exportCsv} disabled={!shown.length} title={pickedRows.length ? "Export the ticked members" : "Export this list as shown"}>
          <Download /> <span className="hidden sm:inline">Export</span>
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by status">
        {chips.map(([k, label]) => (
          <button
            key={k} type="button" onClick={() => setStatus(k)} aria-pressed={status === k}
            className={cn("rounded-full border bg-card px-3 py-1 text-sm font-semibold text-muted-foreground hover:bg-muted", status === k && "border-primary bg-primary text-primary-foreground hover:bg-primary")}
          >
            {label} <span className="ml-1 tabular-nums opacity-70">{counts[k] ?? 0}</span>
          </button>
        ))}
        {filtered && (
          <button type="button" onClick={() => { setQ(""); setTrainer(""); setStatus("all"); }} className="text-sm font-semibold text-accent-blue hover:underline">
            Clear filters
          </button>
        )}
      </div>

      {/* Laptop and tablet: table */}
      <Card className="hidden gap-0 overflow-hidden p-0 md:flex">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b bg-muted/60 text-left text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="w-10 py-2.5 pr-1 pl-4">
                  <input ref={headBox} type="checkbox" checked={allPicked} onChange={toggleAll} aria-label="Select all shown" className="size-4 accent-primary align-middle" />
                </th>
                {visible.map((k) => {
                  const c = COLUMNS.find((x) => x.key === k)!;
                  const on = sort.key === k;
                  const Icon = on ? (sort.dir === "asc" ? ArrowUp : ArrowDown) : ArrowUpDown;
                  return (
                    <th key={k} scope="col" aria-sort={on ? (sort.dir === "asc" ? "ascending" : "descending") : undefined} className={cn("px-3 py-2.5 font-semibold whitespace-nowrap", NUMERIC.has(k) && "text-right")}>
                      <button type="button" onClick={() => clickSort(k)} className={cn("group inline-flex items-center gap-1 hover:text-foreground", on && "text-foreground")}>
                        {c.label}
                        <Icon className={cn("size-3.5", !on && "opacity-0 group-hover:opacity-60")} aria-hidden />
                      </button>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y">
              {shown.map((r) => (
                <tr key={r.id} onClick={(e) => open(e, r.id)} className={cn("cursor-pointer hover:bg-muted/50", picked.has(r.id) && "bg-brand-soft/60 hover:bg-brand-soft")}>
                  <td className="py-2.5 pr-1 pl-4">
                    <input type="checkbox" checked={picked.has(r.id)} onChange={() => toggle(r.id)} aria-label={`Select ${r.name}`} className="size-4 accent-primary align-middle" />
                  </td>
                  {visible.map((k) => (
                    <td key={k} className={cn("px-3 py-2.5 whitespace-nowrap", NUMERIC.has(k) && "text-right tabular-nums")}>
                      <Cell r={r} k={k} today={today} owner={owner} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!shown.length && <Empty filtered={filtered} />}
      </Card>

      {/* Phone: cards */}
      <ul className="grid gap-2 md:hidden" aria-label="Members">
        {shown.map((r) => (
          <li key={r.id}>
            <Card onClick={(e) => open(e, r.id)} className={cn("cursor-pointer gap-2 p-3", picked.has(r.id) && "border-primary bg-brand-soft/60")}>
              <div className="flex items-start gap-3">
                <input type="checkbox" checked={picked.has(r.id)} onChange={() => toggle(r.id)} aria-label={`Select ${r.name}`} className="mt-1 size-5 accent-primary" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link href={`/gym/members/${r.id}`} className="font-semibold hover:underline">{r.name}</Link>
                      <div className="text-xs text-muted-foreground"><span className="font-mono">{r.code}</span> · {formatPhone(r.phone)}</div>
                    </div>
                    <Badge variant={STATUS_VARIANT[r.status]}>{STATUS_LABEL[r.status]}</Badge>
                  </div>
                  <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs">
                    <Fact label="Plan"><Cell r={r} k="plan" today={today} owner={owner} /> {r.pt && <Cell r={r} k="pt" today={today} owner={owner} />}</Fact>
                    <Fact label={r.trialEndsOn && !r.endsOn ? "Trial ends" : "Ends"}><Cell r={r} k="endsOn" today={today} owner={owner} /></Fact>
                    {r.pt && <Fact label="Next session"><Cell r={r} k="nextSession" today={today} owner={owner} /></Fact>}
                    {!owner && <Fact label="Workout plan"><Cell r={r} k="workout" today={today} owner={owner} /></Fact>}
                    <Fact label="Last visit"><Cell r={r} k="lastVisit" today={today} owner={owner} /></Fact>
                    <Fact label="Last assessment"><Cell r={r} k="lastTest" today={today} owner={owner} /></Fact>
                    {owner && <Fact label="Trainer"><Cell r={r} k="trainerName" today={today} owner={owner} /></Fact>}
                    {showMoney && !!r.duePaise && <Fact label="Dues"><Cell r={r} k="duePaise" today={today} owner={owner} /></Fact>}
                  </dl>
                </div>
              </div>
            </Card>
          </li>
        ))}
        {!shown.length && <Card className="p-0"><Empty filtered={filtered} /></Card>}
      </ul>

      <p className="text-xs text-muted-foreground">
        {shown.length === rows.length ? `${rows.length} members` : `${shown.length} of ${rows.length} members`}. Click a row to open the profile.
      </p>

      {pickedRows.length > 0 && (
        <BulkBar
          picked={pickedRows} owner={owner} trainers={trainers}
          onClear={() => setPicked(new Set())} onWhatsApp={() => setWaOpen(true)} onExport={exportCsv}
        />
      )}
      {waOpen && <WhatsAppDialog members={pickedRows} gymName={gymName} onClose={() => setWaOpen(false)} />}
    </div>
  );
}

const NUMERIC = new Set<ColumnKey>(["duePaise", "perWeek", "streak"]);

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="truncate font-medium">{children}</dd>
    </div>
  );
}

function Empty({ filtered }: { filtered: boolean }) {
  return <p className="px-4 py-8 text-center text-sm text-muted-foreground">{filtered ? "Nobody matches these filters." : "No members yet. Add a lead, or import your list under Settings."}</p>;
}

const Muted = ({ children }: { children: React.ReactNode }) => <span className="text-muted-foreground">{children}</span>;

function Cell({ r, k, today, owner }: { r: MemberRow; k: ColumnKey; today: string; owner: boolean }) {
  switch (k) {
    case "code":
      return <span className="font-mono text-xs text-muted-foreground">{r.code}</span>;
    case "name":
      return <Link href={`/gym/members/${r.id}`} className="font-semibold hover:underline">{r.name}</Link>;
    case "phone":
      return <span className="tabular-nums">{formatPhone(r.phone)}</span>;
    case "status":
      return <Badge variant={STATUS_VARIANT[r.status]}>{STATUS_LABEL[r.status]}</Badge>;
    case "joinedOn":
      return r.joinedOn ? <>{day(r.joinedOn)}</> : <Muted>Not yet</Muted>;
    case "plan":
      return r.plan ? <>{r.plan}</> : <Muted>{r.status === "trial" ? "Trial" : "None"}</Muted>;
    case "pt":
      return r.pt ? <Badge variant="good">PT{r.ptLeft != null ? ` · ${r.ptLeft} left` : ""}</Badge> : <Muted>No</Muted>;
    case "trainerName":
      return r.trainerName ? <>{r.trainerName}</> : owner ? <span className="font-semibold text-warn">No trainer</span> : <Muted>None</Muted>;
    case "endsOn": {
      const end = r.endsOn ?? r.trialEndsOn;
      if (!end) return <Muted>None</Muted>;
      if (end < today) return <span className="font-semibold text-bad">Ended {day(end)}</span>;
      return <span className={cn(endingSoon(r, today) && "font-semibold text-warn")}>{!r.endsOn && "Trial · "}{day(end)}</span>;
    }
    case "duePaise":
      return r.duePaise ? <span className="font-semibold text-bad">{rupees(r.duePaise)}</span> : <Muted>Nil</Muted>;
    case "lastVisit": {
      if (!r.lastVisit) return <Muted>No visits</Muted>;
      const stale = Date.parse(today) - Date.parse(r.lastVisit) >= 7 * DAY_MS;
      return <span className={cn(stale && "font-semibold text-warn")} title={day(r.lastVisit)}>{ago(r.lastVisit, today)}</span>;
    }
    case "perWeek":
      return r.perWeek ? <>{r.perWeek.toFixed(1)}</> : <Muted>0</Muted>;
    case "streak":
      return r.streak ? <>{r.streak} wk{r.streak === 1 ? "" : "s"}</> : <Muted>None</Muted>;
    case "lastTest":
      return r.lastTest ? <>{day(r.lastTest)}</> : <span className="text-muted-foreground" title="Fills in once this member does a movement test">Not tested</span>;
    case "nextSession":
      return r.nextSession ? <span className={cn(r.nextSession.slice(0, 10) <= today && "font-semibold")}>{when(r.nextSession, today)}</span> : r.pt ? <span className="text-warn">Not booked</span> : <Muted>None</Muted>;
    case "workout":
      return r.workout ? <>{r.workout}</> : <Muted>No plan</Muted>;
    case "retestDue":
      if (!r.retestDue) return <Muted>After first test</Muted>;
      return <span className={cn(retestOverdue(r, today) && "font-semibold text-bad")}>{retestOverdue(r, today) ? "Overdue · " : ""}{day(r.retestDue)}</span>;
  }
}

/** Plain text of a cell, for CSV. Dates as YYYY-MM-DD so spreadsheets sort them. */
function csvCell(r: MemberRow, k: ColumnKey): string {
  switch (k) {
    case "phone": return formatPhone(r.phone);
    case "status": return STATUS_LABEL[r.status] ?? r.status;
    case "pt": return r.pt ? "Yes" : "No";
    case "endsOn": return r.endsOn ?? r.trialEndsOn ?? "";
    case "duePaise": return r.duePaise != null ? String(r.duePaise / 100) : "";
    case "trainerName": return r.trainerName ?? "";
    case "nextSession": return r.nextSession ? `${dayOfInstant.format(new Date(r.nextSession))} ${time.format(new Date(r.nextSession))}` : "";
    default: return String(r[k] ?? "");
  }
}

function ColumnPicker({ allowed, visible, onChange, defaults }: { allowed: ColumnKey[]; visible: ColumnKey[]; onChange: (c: ColumnKey[]) => void; defaults: ColumnKey[] }) {
  const ref = useRef<HTMLDetailsElement>(null);
  // Close on a click outside.
  useEffect(() => {
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) ref.current.open = false; };
    document.addEventListener("click", h);
    return () => document.removeEventListener("click", h);
  }, []);
  return (
    <details ref={ref} className="relative">
      <summary className="inline-flex h-9 cursor-pointer list-none items-center gap-2 rounded-lg border border-border bg-card px-4 text-sm font-semibold hover:bg-muted [&::-webkit-details-marker]:hidden">
        <Columns3 className="size-4" aria-hidden /> <span className="hidden sm:inline">Columns</span>
      </summary>
      <div className="absolute right-0 z-20 mt-1 w-56 rounded-xl border bg-card p-2 shadow-lg">
        {COLUMNS.filter((c) => allowed.includes(c.key)).map((c) => {
          const fixed = FIXED_COLUMNS.includes(c.key);
          return (
            <label key={c.key} className={cn("flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-muted", fixed && "opacity-60")}>
              <input
                type="checkbox" className="size-4 accent-primary" disabled={fixed} checked={visible.includes(c.key)}
                onChange={(e) => onChange(e.target.checked ? [...visible, c.key] : visible.filter((k) => k !== c.key))}
              />
              {c.label}
            </label>
          );
        })}
        <button type="button" onClick={() => onChange(defaults)} className="mt-1 w-full rounded-md px-2 py-1.5 text-left text-sm font-semibold text-accent-blue hover:bg-muted">
          Reset to default
        </button>
      </div>
    </details>
  );
}

function BulkBar({ picked, owner, trainers, onClear, onWhatsApp, onExport }: {
  picked: MemberRow[]; owner: boolean; trainers: { id: string; name: string }[];
  onClear: () => void; onWhatsApp: () => void; onExport: () => void;
}) {
  const [to, setTo] = useState("");
  const [msg, setMsg] = useState<{ ok?: string; error?: string }>({});
  const [pending, start] = useTransition();
  const assign = () => {
    const fd = new FormData();
    picked.forEach((r) => fd.append("memberId", r.id));
    fd.set("trainerId", to);
    start(async () => {
      const res = await assignTrainerAction({}, fd);
      setMsg(res);
      if (res.ok) setTo("");
    });
  };
  return (
    <div role="region" aria-label="Actions for ticked members" className="sticky bottom-20 z-20 lg:bottom-4">
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border bg-sidebar p-2.5 pl-4 text-white shadow-xl">
        <span className="mr-1 text-sm font-semibold">{picked.length} selected</span>
        {owner && trainers.length > 0 && (
          <div className="flex items-center gap-1.5">
            <UserRoundCog className="size-4 opacity-70" aria-hidden />
            <Select value={to} onChange={(e) => setTo(e.target.value)} aria-label="Reassign trainer" className="h-8 w-auto text-foreground">
              <option value="" disabled>Reassign trainer…</option>
              {trainers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              <option value="none">No trainer</option>
            </Select>
            <Button size="sm" onClick={assign} disabled={!to || pending}>{pending ? "Saving…" : "Assign"}</Button>
          </div>
        )}
        <Button size="sm" variant="outline" className="text-foreground" onClick={onWhatsApp}><MessageCircle /> WhatsApp</Button>
        <Button size="sm" variant="outline" className="text-foreground" onClick={onExport}><Download /> Export</Button>
        <div className="flex-1" />
        <Button size="sm" variant="ghost" className="hover:bg-white/10" onClick={() => { setMsg({}); onClear(); }}><X /> Clear</Button>
      </div>
      {(msg.ok || msg.error) && (
        <Alert variant={msg.error ? "bad" : "good"} className="mt-2">{msg.error ?? msg.ok}</Alert>
      )}
    </div>
  );
}

/**
 * WhatsApp to several members. Until the gym's own WhatsApp number is connected, each message
 * opens WhatsApp on this phone or laptop with the text filled in; staff press send, one by one.
 */
function WhatsAppDialog({ members, gymName, onClose }: { members: MemberRow[]; gymName: string; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [text, setText] = useState(`Hi {name}, this is ${gymName}. `);
  const [sent, setSent] = useState<Set<string>>(new Set());
  useEffect(() => { ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} onClose={onClose} className="m-auto w-[min(34rem,calc(100vw-2rem))] rounded-2xl border bg-card p-0 text-foreground shadow-2xl backdrop:bg-black/40">
      <div className="grid gap-3 p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">WhatsApp {members.length} {members.length === 1 ? "member" : "members"}</h2>
            <p className="text-sm text-muted-foreground">Each tap opens WhatsApp with the message filled in. <code className="rounded bg-muted px-1">{"{name}"}</code> becomes their first name.</p>
          </div>
          <Button variant="ghost" size="icon" onClick={() => ref.current?.close()} aria-label="Close"><X /></Button>
        </div>
        <textarea
          value={text} onChange={(e) => setText(e.target.value)} rows={4} aria-label="Message"
          className="w-full rounded-lg border border-input bg-card px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/40"
        />
        <ul className="max-h-72 divide-y overflow-y-auto rounded-xl border">
          {members.map((m) => (
            <li key={m.id} className="flex items-center gap-3 px-3 py-2">
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-semibold">{m.name}</div>
                <div className="text-xs text-muted-foreground">{formatPhone(m.phone)}</div>
              </div>
              <Button asChild size="sm" variant={sent.has(m.id) ? "outline" : "default"}>
                <a
                  href={waLink(m.phone, text.replaceAll("{name}", firstName(m.name)))} target="_blank" rel="noreferrer"
                  onClick={() => setSent((s) => new Set(s).add(m.id))}
                >
                  {sent.has(m.id) ? <><Check /> Opened</> : <><MessageCircle /> Open</>}
                </a>
              </Button>
            </li>
          ))}
        </ul>
        <p className="text-xs text-muted-foreground">{sent.size} of {members.length} opened.</p>
      </div>
    </dialog>
  );
}
