"use client";
import { useEffect, useMemo, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, ClipboardPaste, Minus, Plus, Search, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  EQUIPMENT_GROUPS,
  GROUPS_WITH_ART,
  ITEM_BY_KEY,
  MAX_QUANTITY,
  PRESETS,
  coverage,
  mergeHave,
  parseEquipmentList,
  presetItems,
  searchEquipment,
  type EquipmentItem,
  type HaveItem,
  type PasteMatch,
} from "@/lib/gym-setup/equipment";
import { cn } from "@/lib/utils";
import { saveEquipmentAction } from "../actions";

type Have = Map<string, number | null>;
const toMap = (list: HaveItem[]): Have => new Map(list.map((h) => [h.key, h.quantity]));
const toList = (m: Have): HaveItem[] => [...m].map(([key, quantity]) => ({ key, quantity }));
const sig = (m: Have) => JSON.stringify([...m].sort(([a], [b]) => a.localeCompare(b)));

export function EquipmentForm({ initial }: { initial: HaveItem[] }) {
  const [have, setHave] = useState<Have>(() => toMap(initial));
  const [savedSig, setSavedSig] = useState(() => sig(toMap(initial)));
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [tickedOnly, setTickedOnly] = useState(false);
  const [open, setOpen] = useState<Set<string>>(() => {
    const withTicks = new Set(initial.map((h) => ITEM_BY_KEY.get(h.key)?.group).filter((g): g is string => !!g));
    return withTicks.size ? withTicks : new Set([EQUIPMENT_GROUPS[0]!.id]);
  });
  const [pasting, setPasting] = useState(false);
  const [pending, start] = useTransition();

  const dirty = sig(have) !== savedSig;
  const cov = useMemo(() => coverage(have.keys()), [have]);
  const counted = [...have.values()].reduce<number>((n, q) => n + (q ?? 0), 0);
  const uncounted = [...have].filter(([k, q]) => q === null && ITEM_BY_KEY.get(k)?.unit).length;

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const update = (fn: (m: Have) => void) => {
    setMsg(null);
    setError(null);
    setHave((prev) => {
      const next = new Map(prev);
      fn(next);
      return next;
    });
  };
  const toggle = (k: string, on: boolean) => update((m) => (on ? m.set(k, m.get(k) ?? null) : m.delete(k)));
  const setQty = (k: string, q: number | null) => update((m) => m.set(k, q === null ? null : Math.min(MAX_QUANTITY, Math.max(1, Math.round(q)))));
  const addMany = (items: HaveItem[]) => {
    update((m) => {
      for (const h of mergeHave(toList(m), items)) m.set(h.key, h.quantity);
    });
    setOpen((o) => new Set([...o, ...items.map((i) => ITEM_BY_KEY.get(i.key)!.group)]));
  };

  const results = useMemo(() => (query.trim() ? searchEquipment(query) : null), [query]);
  const empty = have.size === 0;

  return (
    <div className="grid gap-3">
      <p className="text-sm text-muted-foreground">
        Tick what your gym has. Counts are optional: add them if you know them, skip them if you don&apos;t. Plans only use exercises your gym can do.
      </p>

      <QuickFill empty={empty} onPreset={(id) => addMany(presetItems(id))} onPaste={() => setPasting((p) => !p)} onClear={() => update((m) => m.clear())} />
      {pasting && <PastePanel onAdd={(items) => { addMany(items); setPasting(false); }} onClose={() => setPasting(false)} />}

      <div className="sticky top-0 z-10 -mx-1 grid gap-2 bg-background/95 px-1 py-2 backdrop-blur">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search: pec deck, smith, hex bar, reformer…"
            aria-label="Search equipment"
            className="pl-9"
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className="text-muted-foreground" aria-live="polite">
            <b className="text-foreground tabular-nums">{have.size}</b> ticked
            {counted > 0 && <> · <b className="text-foreground tabular-nums">{counted}</b> counted</>}
            {uncounted > 0 && <> · {uncounted} without a count</>}
          </span>
          <span className="flex gap-1">
            {!results && (
              <>
                <Button size="sm" variant="ghost" onClick={() => setOpen(new Set(EQUIPMENT_GROUPS.map((g) => g.id)))}>Open all</Button>
                <Button size="sm" variant="ghost" onClick={() => setOpen(new Set())}>Close all</Button>
              </>
            )}
            <Button size="sm" variant={tickedOnly ? "default" : "outline"} aria-pressed={tickedOnly} onClick={() => setTickedOnly((t) => !t)} disabled={empty && !tickedOnly}>
              Ticked only
            </Button>
          </span>
        </div>
      </div>

      {results ? (
        <Card className="gap-1">
          <h2 className="font-semibold">{results.length ? `${results.length} match${results.length === 1 ? "" : "es"}` : "Nothing matches"}</h2>
          {!results.length && <p className="text-sm text-muted-foreground">Try another name, or the brand your vendor uses.</p>}
          <ul className="grid divide-y">
            {results.filter((i) => !tickedOnly || have.has(i.key)).map((i) => (
              <Row key={i.key} item={i} have={have} toggle={toggle} setQty={setQty} groupLabel />
            ))}
          </ul>
        </Card>
      ) : (
        EQUIPMENT_GROUPS.map((g) => {
          const items = tickedOnly ? g.items.filter((i) => have.has(i.key)) : g.items;
          if (!items.length) return null;
          const n = g.items.filter((i) => have.has(i.key)).length;
          const isOpen = open.has(g.id) || tickedOnly;
          const all = n === g.items.length;
          return (
            <Card key={g.id} className="gap-0 p-0">
              <div className="flex items-center gap-2 p-3 sm:p-4">
                <button
                  type="button"
                  className="flex min-w-0 flex-1 items-center gap-2 text-left"
                  aria-expanded={isOpen}
                  onClick={() => setOpen((o) => { const s = new Set(o); if (s.has(g.id)) s.delete(g.id); else s.add(g.id); return s; })}
                >
                  <ChevronDown className={cn("size-4 shrink-0 transition-transform", !isOpen && "-rotate-90")} aria-hidden />
                  <span className="min-w-0">
                    <span className="block font-semibold">{g.name}</span>
                    <span className="block text-xs text-muted-foreground">{g.hint}</span>
                  </span>
                </button>
                <span className={cn("shrink-0 text-sm tabular-nums", n ? "font-semibold text-brand" : "text-muted-foreground")}>{n} of {g.items.length}</span>
                {isOpen && !tickedOnly && (
                  <Button size="sm" variant="outline" className="shrink-0" onClick={() => update((m) => g.items.forEach((i) => (all ? m.delete(i.key) : m.set(i.key, m.get(i.key) ?? null))))}>
                    {all ? "Untick all" : "Tick all"}
                  </Button>
                )}
              </div>
              {isOpen && (
                <ul className="grid divide-y border-t px-3 sm:px-4 lg:grid-cols-2 lg:gap-x-6 lg:divide-y-0">
                  {items.map((i) => (
                    <Row key={i.key} item={i} have={have} toggle={toggle} setQty={setQty} />
                  ))}
                </ul>
              )}
            </Card>
          );
        })
      )}

      <div className="sticky bottom-20 grid gap-2 rounded-2xl border bg-card p-3 shadow-sm sm:flex sm:items-center sm:justify-between lg:bottom-4">
        <span className="text-xs text-muted-foreground">
          <b className="text-foreground tabular-nums">{cov.available} of {cov.total}</b> exercises in the library can be prescribed with this kit.
        </span>
        <span className="flex items-center justify-end gap-3">
          {error && <span role="alert" className="text-sm font-semibold text-destructive">{error}</span>}
          {msg && <span role="status" className="text-sm font-semibold text-good">{msg}</span>}
          <Button
            disabled={!dirty || pending}
            onClick={() =>
              start(async () => {
                try {
                  await saveEquipmentAction(toList(have));
                  setSavedSig(sig(have));
                  setMsg("Saved");
                } catch {
                  setError("Couldn't save. Try again.");
                }
              })
            }
          >
            {pending ? "Saving…" : dirty ? "Save equipment" : "Saved"}
          </Button>
        </span>
      </div>
    </div>
  );
}

function Row({ item, have, toggle, setQty, groupLabel }: { item: EquipmentItem; have: Have; toggle: (k: string, on: boolean) => void; setQty: (k: string, q: number | null) => void; groupLabel?: boolean }) {
  const [zoom, setZoom] = useState(false);
  const on = have.has(item.key);
  const q = have.get(item.key) ?? null;
  const group = groupLabel ? EQUIPMENT_GROUPS.find((g) => g.id === item.group)?.name : null;
  const id = `eq-${item.key}`;
  useEffect(() => {
    if (!zoom) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setZoom(false);
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [zoom]);
  return (
    <li className="flex min-h-12 flex-wrap items-center gap-x-3 gap-y-1 py-2">
      <span className="flex min-w-0 flex-1 items-center gap-3">
        <input id={id} type="checkbox" className="size-5 shrink-0 cursor-pointer accent-[var(--color-brand)]" checked={on} onChange={(e) => toggle(item.key, e.target.checked)} />
        {item.image ? (
          <button type="button" onClick={() => setZoom(true)} aria-label={`See a drawing of ${item.name}`} className={cn("shrink-0 rounded-lg border p-0.5 hover:border-brand", on ? "border-brand bg-brand-soft" : "bg-card")}>
            <Art src={item.image} className={cn("size-10", on ? "bg-brand" : "bg-muted-foreground")} />
          </button>
        ) : (
          GROUPS_WITH_ART.has(item.group) && <span className="size-11 shrink-0" aria-hidden />
        )}
        <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer">
          <span className={cn("block text-sm", on && "font-semibold")}>{item.name}</span>
          {(group || (item.aliases.length > 0 && !on)) && (
            <span className="block truncate text-xs text-muted-foreground">{group ?? `Also: ${item.aliases.slice(0, 3).join(", ")}`}</span>
          )}
        </label>
      </span>
      {on && item.unit && <Stepper name={item.name} unit={item.unit} value={q} onChange={(v) => setQty(item.key, v)} />}
      {zoom && item.image && createPortal(
        <div role="dialog" aria-modal="true" aria-label={item.name} className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4" onClick={() => setZoom(false)}>
          <div className="grid w-full max-w-xs gap-2 rounded-2xl bg-card p-4 text-center shadow-lg" onClick={(e) => e.stopPropagation()}>
            <Art src={item.image} className="mx-auto size-56 bg-brand" />
            <div className="font-semibold">{item.name}</div>
            {item.aliases.length > 0 && <div className="text-xs text-muted-foreground">Also called {item.aliases.join(", ")}</div>}
            <div className="mt-1 flex justify-center gap-2">
              <Button size="sm" onClick={() => { toggle(item.key, !on); setZoom(false); }}>{on ? "Untick" : "We have this"}</Button>
              <Button size="sm" variant="outline" autoFocus onClick={() => setZoom(false)}>Close</Button>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </li>
  );
}

/** Draws a catalogue SVG in the given background colour (the files use currentColor, which an <img> can't set). */
function Art({ src, className }: { src: string; className?: string }) {
  const mask = { maskImage: `url(${src})`, WebkitMaskImage: `url(${src})`, maskSize: "contain", WebkitMaskSize: "contain", maskRepeat: "no-repeat", WebkitMaskRepeat: "no-repeat", maskPosition: "center", WebkitMaskPosition: "center" };
  return <span className={cn("block", className)} style={mask} aria-hidden />;
}

function Stepper({ name, unit, value, onChange }: { name: string; unit: string; value: number | null; onChange: (v: number | null) => void }) {
  return (
    <span className="ml-8 flex items-center gap-1 sm:ml-0">
      <button type="button" className="grid size-8 place-items-center rounded-lg border hover:bg-muted disabled:opacity-40" aria-label={`One fewer ${name}`} disabled={value === null} onClick={() => onChange(value && value > 1 ? value - 1 : null)}>
        <Minus className="size-4" aria-hidden />
      </button>
      <input
        inputMode="numeric"
        className="h-8 w-12 rounded-lg border bg-card text-center text-sm tabular-nums"
        aria-label={`How many: ${name} (${unit}), optional`}
        placeholder="–"
        value={value ?? ""}
        onChange={(e) => {
          const d = e.target.value.replace(/\D/g, "");
          onChange(d ? Number(d) : null);
        }}
      />
      <button type="button" className="grid size-8 place-items-center rounded-lg border hover:bg-muted" aria-label={`One more ${name}`} onClick={() => onChange((value ?? 0) + 1)}>
        <Plus className="size-4" aria-hidden />
      </button>
      <span className="w-16 text-xs text-muted-foreground">{unit}</span>
    </span>
  );
}

function QuickFill({ empty, onPreset, onPaste, onClear }: { empty: boolean; onPreset: (id: string) => void; onPaste: () => void; onClear: () => void }) {
  return (
    <Card className={cn("gap-3", empty && "border-brand bg-brand-soft")}>
      <div className="flex items-start gap-2">
        <Sparkles className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden />
        <div>
          <h2 className="font-semibold">{empty ? "Start from a typical gym" : "Quick fill"}</h2>
          <p className="text-sm text-muted-foreground">
            {empty ? "Pick the closest match. We tick the usual kit and counts, then you fix what's different." : "Adding a starter set or a pasted list keeps what you've already ticked."}
          </p>
        </div>
      </div>
      {empty ? (
        <div className="grid gap-2 sm:grid-cols-2">
          {PRESETS.map((p) => (
            <button key={p.id} type="button" onClick={() => onPreset(p.id)} className="rounded-xl border bg-card p-3 text-left hover:border-brand">
              <span className="block text-sm font-semibold">{p.name}</span>
              <span className="block text-xs text-muted-foreground">{p.description}</span>
              <span className="mt-1 block text-xs font-semibold text-brand">{Object.keys(p.items).length} items</span>
            </button>
          ))}
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          {PRESETS.map((p) => (
            <Button key={p.id} variant="outline" size="sm" title={p.description} onClick={() => onPreset(p.id)}>
              <Plus className="size-4" aria-hidden /> {p.name}
            </Button>
          ))}
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" onClick={onPaste}>
          <ClipboardPaste className="size-4" aria-hidden /> Paste a list
        </Button>
        {!empty && (
          <Button variant="ghost" size="sm" onClick={onClear}>
            Untick everything
          </Button>
        )}
      </div>
    </Card>
  );
}

function PastePanel({ onAdd, onClose }: { onAdd: (items: HaveItem[]) => void; onClose: () => void }) {
  const [text, setText] = useState("");
  const [rows, setRows] = useState<(PasteMatch & { use: boolean })[] | null>(null);
  const matched = rows?.filter((r) => r.item) ?? [];
  const missed = rows?.filter((r) => !r.item) ?? [];
  const chosen = matched.filter((r) => r.use);
  return (
    <Card className="gap-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="font-semibold">Paste a list</h2>
          <p className="text-sm text-muted-foreground">From a vendor invoice, a WhatsApp note or an Excel column. One item per line; a count like &quot;x 4&quot; or &quot;4 nos&quot; is picked up.</p>
        </div>
        <Button variant="ghost" size="icon" aria-label="Close" onClick={onClose}><X className="size-4" /></Button>
      </div>
      {!rows ? (
        <>
          <textarea
            className="min-h-40 w-full rounded-lg border bg-card p-3 text-sm"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={"Treadmill x 6\nSpinning bike - 10 nos\nHammer chest press\nDumbbells 2.5 to 40 kg, 16 pairs\nFID bench 4"}
            aria-label="Equipment list"
          />
          <Button className="justify-self-start" disabled={!text.trim()} onClick={() => setRows(parseEquipmentList(text).map((r) => ({ ...r, use: !!r.item })))}>
            Find these
          </Button>
        </>
      ) : (
        <>
          {matched.length > 0 && (
            <ul className="grid divide-y rounded-lg border">
              {matched.map((r, i) => (
                <li key={i} className="flex items-center gap-3 p-2 text-sm">
                  <input type="checkbox" className="size-4 accent-[var(--color-brand)]" checked={r.use} aria-label={`Add ${r.item!.name}`} onChange={(e) => setRows((rs) => rs!.map((x) => (x === r ? { ...x, use: e.target.checked } : x)))} />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{r.item!.name}{r.quantity && r.item!.unit ? ` × ${r.quantity}` : ""}</span>
                    <span className="block truncate text-xs text-muted-foreground">from “{r.line}”</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
          {missed.length > 0 && (
            <div className="text-sm">
              <p className="font-semibold">Not recognised ({missed.length})</p>
              <p className="text-xs text-muted-foreground">Search for these by hand below.</p>
              <ul className="mt-1 list-disc pl-5 text-muted-foreground">{missed.map((r, i) => <li key={i}>{r.line}</li>)}</ul>
            </div>
          )}
          <div className="flex gap-2">
            <Button disabled={!chosen.length} onClick={() => onAdd(chosen.map((r) => ({ key: r.item!.key, quantity: r.item!.unit ? r.quantity : null })))}>
              Tick {chosen.length} item{chosen.length === 1 ? "" : "s"}
            </Button>
            <Button variant="outline" onClick={() => setRows(null)}>Edit list</Button>
          </div>
        </>
      )}
    </Card>
  );
}
