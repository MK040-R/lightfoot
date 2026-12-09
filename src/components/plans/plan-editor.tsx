"use client";
import { useActionState, useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Plus, Search, Trash2, X } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/members/fields";
import { GOALS } from "@/lib/intake/catalogue";
import { LEVELS, LIMITS, type PickerOption, type PlanContent, type PlanItem } from "@/lib/plans/content";
import type { Sharing } from "@/lib/plans/service";
import { savePlanTemplateAction, type PlanFormState } from "@/app/gym/plans/actions";
import { cn } from "@/lib/utils";

export type EditorInitial = {
  id: string | null;
  name: string;
  goal: string | null;
  level: string;
  notes: string;
  content: PlanContent;
  sharing: Sharing;
  sharedWith: string[];
};

const blankDay = (n: number) => ({ name: `Day ${n}`, items: [] as PlanItem[] });

/** Build or change a workout plan: days, exercises from the library or the gym's machines, doses, sharing. */
export function PlanEditor({ initial, options, trainers }: { initial: EditorInitial; options: PickerOption[]; trainers: { id: string; name: string }[] }) {
  const router = useRouter();
  const [name, setName] = useState(initial.name);
  const [goal, setGoal] = useState(initial.goal ?? "");
  const [level, setLevel] = useState(initial.level);
  const [notes, setNotes] = useState(initial.notes);
  const [days, setDays] = useState(initial.content.days.length ? initial.content.days : [blankDay(1)]);
  const [sharing, setSharing] = useState<Sharing>(initial.sharing);
  const [sharedWith, setSharedWith] = useState<string[]>(initial.sharedWith);
  const [picking, setPicking] = useState<number | null>(null);
  const [state, action] = useActionState<PlanFormState, FormData>(savePlanTemplateAction, {});
  const [pending, start] = useTransition();

  useEffect(() => {
    if (state.ok && state.planId) router.push(`/gym/plans/${state.planId}`);
  }, [state.ok, state.planId, state.n, router]);

  const setDay = (d: number, patch: Partial<(typeof days)[number]>) => setDays((all) => all.map((x, i) => (i === d ? { ...x, ...patch } : x)));
  const setItem = (d: number, j: number, patch: Partial<PlanItem>) => setDay(d, { items: days[d]!.items.map((it, k) => (k === j ? { ...it, ...patch } : it)) });
  const move = (d: number, j: number, by: -1 | 1) => {
    const items = [...days[d]!.items];
    const k = j + by;
    if (k < 0 || k >= items.length) return;
    [items[j], items[k]] = [items[k]!, items[j]!];
    setDay(d, { items });
  };
  const add = (d: number, o: PickerOption | null, custom?: string) =>
    setDay(d, {
      items: [
        ...days[d]!.items,
        o
          ? { ref: o.ref, name: o.name, sets: o.dose.sets, reps: o.dose.reps, restS: o.dose.restS, perSide: o.dose.perSide, note: "" }
          : { ref: "custom", name: custom ?? "", sets: 3, reps: "10", restS: 60, perSide: false, note: "" },
      ],
    });

  const submit = () => {
    const fd = new FormData();
    if (initial.id) fd.set("id", initial.id);
    fd.set("plan", JSON.stringify({ name, goal: goal || null, level, notes: notes || null, content: { days }, sharing, sharedWith }));
    start(() => action(fd));
  };

  return (
    <div className="grid gap-4">
      <Card>
        <div className="grid gap-3 sm:grid-cols-[2fr_1fr_1fr]">
          <Field label="Plan name" htmlFor="pl-name">
            <Input id="pl-name" value={name} maxLength={80} placeholder="e.g. Beginner full body, 3 days" onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="Goal" htmlFor="pl-goal">
            <Select id="pl-goal" value={goal} onChange={(e) => setGoal(e.target.value)}>
              <option value="">Any goal</option>
              {GOALS.map((g) => <option key={g.key} value={g.key}>{g.label}</option>)}
            </Select>
          </Field>
          <Field label="Level" htmlFor="pl-level">
            <Select id="pl-level" value={level} onChange={(e) => setLevel(e.target.value)}>
              {LEVELS.map((l) => <option key={l.key} value={l.key}>{l.label}</option>)}
            </Select>
          </Field>
        </div>
        <Field label="Notes for the member (optional)" htmlFor="pl-notes">
          <Input id="pl-notes" value={notes} maxLength={500} placeholder="e.g. Warm up 5 minutes on the treadmill first. Rest a day between sessions." onChange={(e) => setNotes(e.target.value)} />
        </Field>
      </Card>

      {days.map((day, d) => (
        <Card key={d} className="gap-3">
          <div className="flex items-center gap-2">
            <Input aria-label={`Day ${d + 1} name`} value={day.name} maxLength={40} onChange={(e) => setDay(d, { name: e.target.value })} className="max-w-64 font-semibold" />
            <span className="text-sm text-muted-foreground">{day.items.length} exercise{day.items.length === 1 ? "" : "s"}</span>
            <div className="flex-1" />
            {days.length > 1 && (
              <Button type="button" variant="ghost" size="sm" onClick={() => setDays((all) => all.filter((_, i) => i !== d))} aria-label={`Remove ${day.name}`}>
                <Trash2 /> Remove day
              </Button>
            )}
          </div>

          {day.items.length > 0 && (
            <ol className="grid gap-2">
              {day.items.map((it, j) => (
                <li key={j} className="grid gap-2 rounded-xl border p-3">
                  <div className="flex items-start gap-2">
                    <span className="mt-2 w-5 text-right text-sm font-semibold text-muted-foreground tabular-nums">{j + 1}</span>
                    {it.ref === "custom" ? (
                      <Input aria-label="Exercise name" value={it.name} maxLength={LIMITS.name} placeholder="Exercise name" onChange={(e) => setItem(d, j, { name: e.target.value })} className="flex-1" />
                    ) : (
                      <div className="mt-2 flex-1 font-semibold">{it.name}</div>
                    )}
                    <Button type="button" variant="ghost" size="icon" aria-label="Move up" disabled={j === 0} onClick={() => move(d, j, -1)}><ArrowUp /></Button>
                    <Button type="button" variant="ghost" size="icon" aria-label="Move down" disabled={j === day.items.length - 1} onClick={() => move(d, j, 1)}><ArrowDown /></Button>
                    <Button type="button" variant="ghost" size="icon" aria-label={`Remove ${it.name}`} onClick={() => setDay(d, { items: day.items.filter((_, k) => k !== j) })}><X /></Button>
                  </div>
                  <div className="ml-7 flex flex-wrap items-end gap-2">
                    <label className="grid gap-1 text-xs font-semibold text-muted-foreground">Sets
                      <Input type="number" min={1} max={10} value={it.sets ?? ""} className="h-9 w-16" onChange={(e) => setItem(d, j, { sets: e.target.value ? Math.max(1, Math.min(10, Number(e.target.value))) : null })} />
                    </label>
                    <label className="grid gap-1 text-xs font-semibold text-muted-foreground">Reps or time
                      <Input value={it.reps} maxLength={16} placeholder="10, 8-12, 30 s" className="h-9 w-28" onChange={(e) => setItem(d, j, { reps: e.target.value })} />
                    </label>
                    <label className="grid gap-1 text-xs font-semibold text-muted-foreground">Rest (s)
                      <Input type="number" min={0} max={600} step={15} value={it.restS ?? ""} className="h-9 w-20" onChange={(e) => setItem(d, j, { restS: e.target.value ? Math.max(0, Math.min(600, Number(e.target.value))) : null })} />
                    </label>
                    <label className="flex h-9 items-center gap-1.5 text-sm">
                      <input type="checkbox" checked={it.perSide} onChange={(e) => setItem(d, j, { perSide: e.target.checked })} className="size-4 accent-primary" /> Each side
                    </label>
                    <Input aria-label="Note" value={it.note} maxLength={LIMITS.note} placeholder="Note (weight, tempo, cue)" className="h-9 min-w-40 flex-1" onChange={(e) => setItem(d, j, { note: e.target.value })} />
                  </div>
                </li>
              ))}
            </ol>
          )}

          {picking === d ? (
            <Picker options={options} onPick={(o) => add(d, o)} onCustom={(n) => add(d, null, n)} onClose={() => setPicking(null)} taken={new Set(day.items.map((i) => i.ref))} />
          ) : (
            <div>
              <Button type="button" variant="outline" size="sm" disabled={day.items.length >= LIMITS.itemsPerDay} onClick={() => setPicking(d)}><Plus /> Add exercises</Button>
            </div>
          )}
        </Card>
      ))}

      {days.length < LIMITS.days && (
        <div>
          <Button type="button" variant="outline" onClick={() => { setDays((all) => [...all, blankDay(all.length + 1)]); setPicking(days.length); }}>
            <Plus /> Add a day
          </Button>
        </div>
      )}

      <Card className="gap-3">
        <div className="font-semibold">Who can see this plan</div>
        <div className="grid gap-2 text-sm" role="radiogroup">
          {([["private", "Only me", "The owner can always see it."], ["gym", "All trainers in the gym", "They can give it to their members or copy it."], ["some", "Chosen trainers", ""]] as const).map(([k, label, hint]) => (
            <label key={k} className="flex items-start gap-2">
              <input type="radio" name="sharing" checked={sharing === k} onChange={() => setSharing(k)} className="mt-0.5 size-4 accent-primary" />
              <span><b>{label}</b>{hint && <span className="text-muted-foreground"> · {hint}</span>}</span>
            </label>
          ))}
        </div>
        {sharing === "some" && (
          <div className="flex flex-wrap gap-1.5">
            {trainers.map((t) => {
              const on = sharedWith.includes(t.id);
              return (
                <button
                  key={t.id} type="button" aria-pressed={on}
                  onClick={() => setSharedWith((s) => (on ? s.filter((x) => x !== t.id) : [...s, t.id]))}
                  className={cn("rounded-full border px-3 py-1 text-sm font-semibold", on ? "border-brand bg-brand text-white" : "text-muted-foreground")}
                >
                  {t.name}
                </button>
              );
            })}
            {!trainers.length && <span className="text-sm text-muted-foreground">No other trainers yet.</span>}
          </div>
        )}
      </Card>

      {state.error && <Alert variant="bad">{state.error}</Alert>}
      <div className="flex gap-2">
        <Button type="button" onClick={submit} disabled={pending}>{pending ? "Saving…" : initial.id ? "Save changes" : "Save plan"}</Button>
        <Button type="button" variant="ghost" onClick={() => router.back()}>Cancel</Button>
      </div>
    </div>
  );
}

/** Search the library and the gym's machines; tap to add. */
function Picker({ options, onPick, onCustom, onClose, taken }: {
  options: PickerOption[];
  onPick: (o: PickerOption) => void;
  onCustom: (name: string) => void;
  onClose: () => void;
  taken: Set<string>;
}) {
  const [q, setQ] = useState("");
  const [all, setAll] = useState(false);
  const shown = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return options.filter((o) => (all || o.available) && words.every((w) => `${o.name} ${o.group}`.toLowerCase().includes(w)));
  }, [options, q, all]);
  const groups = useMemo(() => {
    const m = new Map<string, PickerOption[]>();
    for (const o of shown) m.set(o.group, [...(m.get(o.group) ?? []), o]);
    return [...m.entries()];
  }, [shown]);
  return (
    <div className="grid gap-3 rounded-xl border bg-muted/30 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-48 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search: squat, row, leg press, treadmill…" className="pl-9" aria-label="Search exercises" />
        </div>
        <label className="flex items-center gap-1.5 text-sm">
          <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} className="size-4 accent-primary" /> Include ones we lack kit for
        </label>
        <Button type="button" variant="ghost" size="sm" onClick={onClose}>Done</Button>
      </div>
      <div className="max-h-80 overflow-y-auto rounded-lg border bg-card">
        {groups.map(([g, list]) => (
          <div key={g}>
            <div className="sticky top-0 bg-muted px-3 py-1 text-xs font-bold text-muted-foreground">{g}</div>
            <ul>
              {list.map((o) => (
                <li key={o.ref}>
                  <button type="button" onClick={() => onPick(o)} className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-muted">
                    <Plus className="size-4 shrink-0 text-brand" aria-hidden />
                    <span className="flex-1">
                      <span className="font-medium">{o.name}</span>
                      {o.needs && <span className="text-xs text-muted-foreground"> · {o.needs}</span>}
                    </span>
                    {taken.has(o.ref) && <Badge variant="outline">Added</Badge>}
                    {!o.available && <Badge variant="warn">No kit</Badge>}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
        {!shown.length && <p className="px-3 py-3 text-sm text-muted-foreground">Nothing matches. Add it as your own exercise below.</p>}
      </div>
      <div>
        <Button type="button" variant="outline" size="sm" onClick={() => onCustom(q.trim().slice(0, LIMITS.name))}>
          <Plus /> {q.trim() ? `Add "${q.trim().slice(0, 30)}" as my own exercise` : "Add my own exercise"}
        </Button>
      </div>
    </div>
  );
}
