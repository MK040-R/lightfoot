"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { Starter } from "@/lib/gym-setup/finish";
import { addStartersAction } from "./actions";

type Row = Starter & { on: boolean; hint: string };

// The usual shapes of an Indian gym's price list. No prices are filled in: the owner types theirs.
const START: Row[] = [
  { kind: "plan", name: "1 month", days: 30, price: "", on: true, hint: "e.g. 1500" },
  { kind: "plan", name: "3 months", days: 90, price: "", on: true, hint: "e.g. 4000" },
  { kind: "plan", name: "6 months", days: 180, price: "", on: true, hint: "e.g. 7000" },
  { kind: "plan", name: "12 months", days: 365, price: "", on: true, hint: "e.g. 12000" },
  { kind: "package", name: "PT 12 sessions", sessions: 12, days: 45, price: "", on: false, hint: "e.g. 9600" },
  { kind: "package", name: "PT 24 sessions", sessions: 24, days: 90, price: "", on: false, hint: "e.g. 18000" },
];

/** One-screen price list: tick the plans you sell and type your price beside each. */
export function StarterPrices() {
  const [rows, setRows] = useState<Row[]>(START);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const set = (i: number, patch: Partial<Row>) => setRows((cur) => cur.map((r, j) => (j === i ? ({ ...r, ...patch } as Row) : r)));
  const ticked = rows.filter((r) => r.on);
  const missing = ticked.filter((r) => !r.price.trim());

  const save = () => {
    setError(null);
    start(async () => {
      const res = await addStartersAction(ticked.map(({ on: _on, hint: _hint, ...s }) => s));
      if (!res.ok) return setError(res.error);
      setDone(`${res.plans} plan${res.plans === 1 ? "" : "s"}${res.packages ? ` and ${res.packages} PT package${res.packages === 1 ? "" : "s"}` : ""} added.`);
      setRows(START);
      router.refresh();
    });
  };

  const group = (kind: Starter["kind"], title: string) => (
    <fieldset className="grid gap-1.5">
      <legend className="mb-1 text-xs font-semibold text-muted-foreground">{title}</legend>
      {rows.map((r, i) =>
        r.kind !== kind ? null : (
          <div key={r.name} className={cn("flex items-center gap-3 rounded-xl border px-3 py-2", r.on ? "border-brand bg-brand-soft/40" : "bg-card")}>
            <input id={`st-${i}`} type="checkbox" className="size-5 shrink-0 accent-[var(--color-brand)]" checked={r.on} onChange={(e) => set(i, { on: e.target.checked })} />
            <label htmlFor={`st-${i}`} className="min-w-0 flex-1 cursor-pointer">
              <span className="block text-sm font-semibold">{r.name}</span>
              <span className="block text-xs text-muted-foreground">{r.kind === "plan" ? `${r.days} days` : `use within ${r.days} days`}</span>
            </label>
            <span className="text-sm text-muted-foreground" aria-hidden>₹</span>
            <input
              aria-label={`Price for ${r.name} in rupees`} inputMode="numeric" placeholder={r.hint} value={r.price} disabled={!r.on}
              onChange={(e) => set(i, { price: e.target.value })}
              className="h-9 w-28 rounded-lg border border-input bg-card px-2.5 text-right text-sm tabular-nums outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/40 disabled:opacity-50"
            />
          </div>
        ),
      )}
    </fieldset>
  );

  return (
    <Card>
      <div>
        <div className="font-semibold">Your price list in one go</div>
        <p className="text-sm text-muted-foreground">Tick what you sell and type your price. You can rename them, change the days or add more below.</p>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {group("plan", "Memberships")}
        {group("package", "Personal training")}
      </div>
      {done && <Alert variant="good"><Check /> {done}</Alert>}
      {error && <Alert variant="bad">{error}</Alert>}
      <div className="flex justify-end">
        <Button onClick={save} disabled={pending || !ticked.length || missing.length > 0}>
          {pending ? "Adding…" : missing.length ? `Type ${missing.length === 1 ? "the price" : `${missing.length} prices`} first` : `Add ${ticked.length} to my price list`}
        </Button>
      </div>
    </Card>
  );
}
