"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ActionButton, ActionForm } from "@/components/members/action-form";
import { Field, Input } from "@/components/members/fields";
import { cn } from "@/lib/utils";
import { addRewardsAction, cancelRewardAction, handOverAction, saveRewardAction } from "@/app/gym/settings/rewards/actions";
import { cancelMyRewardAction, requestRewardAction } from "@/app/me/rewards/actions";

type RewardRow = { id: string; name: string; cost: number; description: string | null; stock: number | null };

export function RewardForm({ reward }: { reward?: RewardRow }) {
  const k = reward?.id ?? "new";
  return (
    <ActionForm action={saveRewardAction} submit={reward ? "Save" : "Add reward"} resetOnOk={!reward} variant={reward ? "outline" : "default"} size="sm">
      {reward && <input type="hidden" name="id" value={reward.id} />}
      <div className="grid gap-3 sm:grid-cols-[2fr_1fr_1fr]">
        <Field label="Reward" htmlFor={`rw-name-${k}`}><Input id={`rw-name-${k}`} name="name" defaultValue={reward?.name} placeholder="Protein shake" required /></Field>
        <Field label="Points" htmlFor={`rw-cost-${k}`} hint="1 point per day they check in"><Input id={`rw-cost-${k}`} name="cost" inputMode="numeric" defaultValue={reward?.cost ?? ""} placeholder="20" required /></Field>
        <Field label="How many left" htmlFor={`rw-stock-${k}`} hint="Blank = no limit"><Input id={`rw-stock-${k}`} name="stock" inputMode="numeric" defaultValue={reward?.stock ?? ""} placeholder="" /></Field>
      </div>
      <Field label="Details (optional)" htmlFor={`rw-desc-${k}`}><Input id={`rw-desc-${k}`} name="description" defaultValue={reward?.description ?? ""} placeholder="Any flavour, at the café counter" /></Field>
    </ActionForm>
  );
}

type Starter = { name: string; cost: string; on: boolean };
// Starting ideas, sized for 1 point per check-in day: about a month of regular visits buys the big ones.
const STARTERS: Starter[] = [
  { name: "Protein shake", cost: "10", on: true },
  { name: "Gym T-shirt", cost: "30", on: true },
  { name: "Free PT session", cost: "40", on: true },
  { name: "1 extra week of membership", cost: "60", on: false },
  { name: "Bring a friend free for a day", cost: "15", on: false },
];

/** One screen to start a reward list: tick ideas, change the points. */
export function StarterRewards() {
  const [rows, setRows] = useState(STARTERS);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<number | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const ticked = rows.filter((r) => r.on);
  const set = (i: number, p: Partial<Starter>) => setRows((c) => c.map((r, j) => (j === i ? { ...r, ...p } : r)));
  return (
    <Card>
      <div>
        <div className="font-semibold">Start with a few rewards</div>
        <p className="text-sm text-muted-foreground">Members earn 1 point for each day they check in. Tick what you&apos;re happy to give and set the points. You fund the rewards; they&apos;re never cash.</p>
      </div>
      <div className="grid gap-1.5">
        {rows.map((r, i) => (
          <div key={r.name} className={cn("flex items-center gap-3 rounded-xl border px-3 py-2", r.on ? "border-brand bg-brand-soft/40" : "bg-card")}>
            <input id={`sr-${i}`} type="checkbox" className="size-5 shrink-0 accent-[var(--color-brand)]" checked={r.on} onChange={(e) => set(i, { on: e.target.checked })} />
            <label htmlFor={`sr-${i}`} className="min-w-0 flex-1 cursor-pointer text-sm font-semibold">{r.name}</label>
            <input
              aria-label={`Points for ${r.name}`} inputMode="numeric" value={r.cost} disabled={!r.on} onChange={(e) => set(i, { cost: e.target.value })}
              className="h-9 w-20 rounded-lg border border-input bg-card px-2.5 text-right text-sm tabular-nums outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/40 disabled:opacity-50"
            />
            <span className="w-10 text-xs text-muted-foreground">points</span>
          </div>
        ))}
      </div>
      {done !== null && <Alert variant="good"><Check /> {done} reward{done === 1 ? "" : "s"} added.</Alert>}
      {error && <Alert variant="bad">{error}</Alert>}
      <div className="flex justify-end">
        <Button
          disabled={pending || !ticked.length}
          onClick={() => start(async () => {
            setError(null);
            const res = await addRewardsAction(ticked.map((r) => ({ name: r.name, cost: Number(r.cost) })));
            if (!res.ok) return setError(res.error);
            setDone(res.n);
            router.refresh();
          })}
        >
          {pending ? "Adding…" : `Add ${ticked.length} reward${ticked.length === 1 ? "" : "s"}`}
        </Button>
      </div>
    </Card>
  );
}

export function HandOverButtons({ id }: { id: string }) {
  return (
    <span className="flex flex-wrap gap-2">
      <ActionButton action={handOverAction} fields={{ id }} variant="default">Handed over</ActionButton>
      <ActionButton action={cancelRewardAction} fields={{ id }} variant="ghost">Can&apos;t give it</ActionButton>
    </span>
  );
}

export function RedeemButton({ id, label }: { id: string; label: string }) {
  return <ActionButton action={requestRewardAction} fields={{ id }} variant="default">{label}</ActionButton>;
}

export function CancelMyRequest({ id }: { id: string }) {
  return <ActionButton action={cancelMyRewardAction} fields={{ id }} variant="ghost">Cancel</ActionButton>;
}
