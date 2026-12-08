"use client";
import { useMemo, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EQUIPMENT, EQUIPMENT_GROUPS, LIBRARY_VERSION, coverage, usesCount } from "@/lib/gym-setup/equipment";
import { cn } from "@/lib/utils";
import { saveEquipmentAction } from "../actions";

export function EquipmentForm({ initial }: { initial: string[] }) {
  const [have, setHave] = useState<string[]>(initial);
  const [saved, setSaved] = useState<string[]>(initial);
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const cov = useMemo(() => coverage(have), [have]);
  const dirty = have.length !== saved.length || have.some((k) => !saved.includes(k));
  const toggle = (k: string, on: boolean) => {
    setMsg(null);
    setHave((h) => (on ? [...h, k] : h.filter((x) => x !== k)));
  };

  return (
    <div className="grid gap-3">
      <p className="text-sm text-muted-foreground">Plans only use exercises your gym can do. Changes apply to new plans, not ones already sent.</p>
      <Card className="flex-row flex-wrap items-center gap-4">
        <div className="min-w-52 flex-1">
          <div className="text-lg font-semibold tabular-nums">{cov.available} of {cov.total} exercises available</div>
          <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuemin={0} aria-valuemax={cov.total} aria-valuenow={cov.available} aria-label="Exercises available">
            <div className="h-full rounded-full bg-brand transition-all" style={{ width: `${(cov.available / cov.total) * 100}%` }} />
          </div>
        </div>
        <dl className="grid grid-cols-[auto_auto] gap-x-3 gap-y-0.5 text-sm text-muted-foreground">
          {cov.byRole.map((r) => (
            <div key={r.role} className="contents">
              <dt>{r.label}</dt>
              <dd className="font-semibold text-foreground tabular-nums">{r.available} of {r.total}</dd>
            </div>
          ))}
        </dl>
      </Card>

      {EQUIPMENT_GROUPS.map(([group, keys]) => (
        <Card key={group}>
          <div className="flex items-baseline justify-between">
            <h2 className="font-semibold">{group}</h2>
            <span className="text-sm text-muted-foreground">{keys.filter((k) => have.includes(k)).length} of {keys.length}</span>
          </div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {keys.map((k) => {
              const on = have.includes(k);
              return (
                <label key={k} className={cn("flex cursor-pointer items-center gap-3 rounded-xl border p-3", on && "border-brand bg-brand-soft")}>
                  <input type="checkbox" className="size-4 accent-[var(--color-brand)]" checked={on} onChange={(e) => toggle(k, e.target.checked)} />
                  <span className="grid">
                    <span className="text-sm font-semibold">{EQUIPMENT[k]}</span>
                    <span className="text-xs text-muted-foreground">{usesCount(k)} exercises use it</span>
                  </span>
                </label>
              );
            })}
          </div>
        </Card>
      ))}

      <div className="sticky bottom-20 flex items-center justify-between gap-3 rounded-2xl border bg-card p-3 shadow-sm lg:bottom-4">
        <span className="text-xs text-muted-foreground">Counts come from the exercise library ({LIBRARY_VERSION}).</span>
        <span className="flex items-center gap-3">
          {msg && <span role="status" className="text-sm font-semibold text-good">{msg}</span>}
          <Button
            disabled={!dirty || pending}
            onClick={() =>
              start(async () => {
                await saveEquipmentAction(have);
                setSaved(have);
                setMsg("Saved");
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
