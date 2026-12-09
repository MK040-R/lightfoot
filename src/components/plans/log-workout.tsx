"use client";
import { useState } from "react";
import { Check } from "lucide-react";
import { ActionForm } from "@/components/members/action-form";
import { doseText, type PlanDay } from "@/lib/plans/content";
import { logWorkoutAction } from "@/app/me/plan/actions";
import { cn } from "@/lib/utils";

/** Today's workout: tick what you did, then save. Ticks already saved today come back ticked. */
export function LogWorkout({ dayIndex, day, cues, doneToday }: { dayIndex: number; day: PlanDay; cues: string[][]; doneToday: number[] }) {
  const [done, setDone] = useState<number[]>(doneToday);
  return (
    <ActionForm action={logWorkoutAction} submit={doneToday.length ? "Update today's log" : `Done: ${done.length} of ${day.items.length}`} pending="Saving…">
      <input type="hidden" name="dayIndex" value={dayIndex} />
      {done.map((i) => <input key={i} type="hidden" name="done" value={i} />)}
      <ol className="grid gap-2">
        {day.items.map((it, i) => {
          const on = done.includes(i);
          return (
            <li key={i}>
              <button
                type="button" aria-pressed={on} onClick={() => setDone((d) => (on ? d.filter((x) => x !== i) : [...d, i]))}
                className={cn("flex w-full items-start gap-3 rounded-xl border p-3 text-left", on && "border-good bg-good-soft")}
              >
                <span className={cn("mt-0.5 grid size-6 shrink-0 place-items-center rounded-full border", on ? "border-good bg-good text-white" : "text-transparent")}><Check className="size-4" /></span>
                <span className="flex-1">
                  <span className="block font-semibold">{it.name}</span>
                  <span className="block text-sm text-muted-foreground">{doseText(it)}</span>
                  {it.note && <span className="block text-sm">{it.note}</span>}
                  {cues[i]?.length ? <span className="block text-xs text-muted-foreground italic">{cues[i]!.join(". ")}.</span> : null}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="home" className="size-4 accent-primary" /> I trained at home today
      </label>
    </ActionForm>
  );
}
