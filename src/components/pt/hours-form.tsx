"use client";
import { useState } from "react";
import { Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ActionForm } from "@/components/members/action-form";
import { Field, Input, Select } from "@/components/members/fields";
import { DAYS, DAY_LABEL, DEFAULT_HOURS, type Hours } from "@/lib/gym-setup/hours";
import { hoursAction } from "@/app/gym/schedule/actions";

/** A trainer's PT hours (up to two shifts a day) and session length. Members book inside these. */
export function HoursForm({ trainerId, initial, sessionMins, note }: { trainerId: string; initial: Hours | null; sessionMins: number; note: string | null }) {
  const [hours, setHours] = useState<Hours>(initial ?? DEFAULT_HOURS);
  const setDay = (d: keyof Hours, ranges: Hours[keyof Hours]) => setHours((h) => ({ ...h, [d]: ranges }));
  return (
    <ActionForm action={hoursAction} submit="Save hours">
      <input type="hidden" name="trainerId" value={trainerId} />
      <input type="hidden" name="hours" value={JSON.stringify(hours)} />
      {note && <p className="text-sm text-muted-foreground">{note}</p>}
      <Field label="One session lasts" htmlFor={`mins-${trainerId}`}>
        <Select id={`mins-${trainerId}`} name="sessionMins" defaultValue={String(sessionMins)} className="max-w-40">
          {[30, 45, 60, 75, 90].map((m) => <option key={m} value={m}>{m} minutes</option>)}
        </Select>
      </Field>
      <ul className="divide-y" aria-label="PT hours">
        {DAYS.map((d) => {
          const ranges = hours[d];
          return (
            <li key={d} className="grid gap-2 py-2 sm:grid-cols-[8rem_1fr] sm:items-center">
              <label className="flex items-center gap-2 text-sm font-semibold">
                <input type="checkbox" checked={ranges.length > 0} onChange={(e) => setDay(d, e.target.checked ? [["06:00", "10:00"]] : [])} className="size-4 accent-primary" />
                {DAY_LABEL[d]}
              </label>
              <div className="grid gap-2">
                {ranges.map(([a, b], i) => (
                  <div key={i} className="flex items-center gap-2">
                    <Input type="time" className="h-9 min-w-0 flex-1 sm:max-w-36" value={a} aria-label={`${DAY_LABEL[d]} shift ${i + 1} starts`} onChange={(e) => setDay(d, ranges.map((r, j) => (j === i ? [e.target.value, r[1]] : r)) as Hours[typeof d])} />
                    <span className="text-sm text-muted-foreground">to</span>
                    <Input type="time" className="h-9 min-w-0 flex-1 sm:max-w-36" value={b} aria-label={`${DAY_LABEL[d]} shift ${i + 1} ends`} onChange={(e) => setDay(d, ranges.map((r, j) => (j === i ? [r[0], e.target.value] : r)) as Hours[typeof d])} />
                    {ranges.length === 2 ? (
                      <Button type="button" variant="ghost" size="icon" aria-label={`Remove ${DAY_LABEL[d]} shift ${i + 1}`} onClick={() => setDay(d, ranges.filter((_, j) => j !== i) as Hours[typeof d])}><X /></Button>
                    ) : ranges.length === 1 ? (
                      <Button type="button" variant="ghost" size="sm" onClick={() => setDay(d, [...ranges, ["17:00", "21:00"]] as Hours[typeof d])}><Plus /> Evening</Button>
                    ) : null}
                  </div>
                ))}
                {ranges.length === 0 && <span className="text-sm text-muted-foreground">No PT</span>}
              </div>
            </li>
          );
        })}
      </ul>
    </ActionForm>
  );
}
