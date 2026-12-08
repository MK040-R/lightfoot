"use client";
import { useActionState, useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { assignTrainerAction } from "@/app/gym/members/actions";
import { Select } from "./fields";

/** Owner: tick members in the list below, pick a trainer, assign them all at once. */
export function BulkAssignForm({ trainers, children }: { trainers: { id: string; name: string }[]; children: React.ReactNode }) {
  const [state, formAction] = useActionState(assignTrainerAction, {});
  const [pending, start] = useTransition();
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const fd = new FormData(form);
        start(() => {
          formAction(fd);
          form.querySelectorAll<HTMLInputElement>('input[name="memberId"]').forEach((i) => (i.checked = false));
        });
      }}
      className="grid gap-3"
    >
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor="bulk-trainer" className="text-sm font-semibold">Assign ticked members to</label>
        <Select id="bulk-trainer" name="trainerId" defaultValue="" className="w-auto">
          <option value="" disabled>Pick a trainer</option>
          {trainers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          <option value="none">No trainer</option>
        </Select>
        <Button type="submit" variant="outline" size="sm" disabled={pending}>{pending ? "Assigning…" : "Assign"}</Button>
      </div>
      {state.error && <Alert variant="bad">{state.error}</Alert>}
      {state.ok && <Alert variant="good">{state.ok}</Alert>}
      {children}
    </form>
  );
}
