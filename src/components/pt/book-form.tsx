"use client";
import { useState } from "react";
import { ActionForm } from "@/components/members/action-form";
import { Field, Input, Select } from "@/components/members/fields";
import { DAYS, type Day } from "@/lib/gym-setup/hours";
import { bookAction } from "@/app/gym/schedule/actions";

const SHORT: Record<Day, string> = { mon: "Mon", tue: "Tue", wed: "Wed", thu: "Thu", fri: "Fri", sat: "Sat", sun: "Sun" };

export type BookOption = { memberId: string; label: string; left: number };

function weekdayOf(day: string): Day {
  const js = new Date(day + "T00:00:00Z").getUTCDay();
  return DAYS[(js + 6) % 7]!;
}

/** Book a PT session for a member, once or every week on chosen days until the package runs out. */
export function BookForm({ options, today, defaultMemberId, defaultDay }: { options: BookOption[]; today: string; defaultMemberId?: string; defaultDay?: string }) {
  const [day, setDay] = useState(defaultDay ?? today);
  const [repeat, setRepeat] = useState(false);
  const [weekdays, setWeekdays] = useState<Day[]>([weekdayOf(defaultDay ?? today)]);
  const [memberId, setMemberId] = useState(defaultMemberId ?? options[0]?.memberId ?? "");
  const left = options.find((o) => o.memberId === memberId)?.left ?? 0;
  const perWeek = Math.max(weekdays.length, 1);
  const [weeksTyped, setWeeksTyped] = useState<string | null>(null);
  const weeks = weeksTyped ?? String(Math.min(12, Math.max(1, Math.ceil(left / perWeek))));

  if (!options.length) {
    return <p className="text-sm text-muted-foreground">Nobody has PT sessions left to book. Sell a PT package from a member&apos;s profile first.</p>;
  }

  return (
    <ActionForm action={bookAction} submit="Book" pending="Booking…">
      <div className="grid gap-3 sm:grid-cols-[2fr_1fr_1fr]">
        <Field label="Member" htmlFor="bk-member">
          <Select id="bk-member" name="memberId" value={memberId} onChange={(e) => setMemberId(e.target.value)}>
            {options.map((o) => <option key={o.memberId} value={o.memberId}>{o.label}</option>)}
          </Select>
        </Field>
        <Field label="Date" htmlFor="bk-day">
          <Input
            id="bk-day" name="day" type="date" min={today} value={day} required
            onChange={(e) => {
              setDay(e.target.value);
              if (e.target.value && !repeat) setWeekdays([weekdayOf(e.target.value)]);
            }}
          />
        </Field>
        <Field label="Time" htmlFor="bk-time">
          <Input id="bk-time" name="time" type="time" step={900} defaultValue="07:00" required />
        </Field>
      </div>
      <label className="flex items-center gap-2 text-sm font-semibold">
        <input type="checkbox" name="repeat" checked={repeat} onChange={(e) => setRepeat(e.target.checked)} className="size-4 accent-primary" />
        Repeat every week
      </label>
      {repeat && (
        <div className="grid gap-3 rounded-xl border p-3">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Days of the week">
            {DAYS.map((d) => {
              const on = weekdays.includes(d);
              return (
                <label key={d} className={`cursor-pointer rounded-full border px-3 py-1 text-sm font-semibold ${on ? "border-brand bg-brand text-white" : "text-muted-foreground"}`}>
                  <input
                    type="checkbox" name="weekday" value={d} checked={on} className="sr-only"
                    onChange={(e) => setWeekdays((w) => (e.target.checked ? [...w, d] : w.filter((x) => x !== d)))}
                  />
                  {SHORT[d]}
                </label>
              );
            })}
          </div>
          <Field label="For how many weeks" htmlFor="bk-weeks" hint={`${left} session${left === 1 ? "" : "s"} left to book. ${perWeek} a week uses them up in about ${Math.ceil(left / perWeek)} week${Math.ceil(left / perWeek) === 1 ? "" : "s"}. We stop when the package runs out.`}>
            <Input id="bk-weeks" name="weeks" type="number" min={1} max={12} value={weeks} onChange={(e) => setWeeksTyped(e.target.value)} className="max-w-28" />
          </Field>
        </div>
      )}
      <Field label="Note (optional)" htmlFor="bk-note">
        <Input id="bk-note" name="note" maxLength={200} placeholder="e.g. Legs, bring shoes" />
      </Field>
    </ActionForm>
  );
}
