"use client";
import { addLeadAction } from "@/app/gym/members/actions";
import { LEAD_SOURCES } from "@/lib/members/options";
import { ActionForm } from "./action-form";
import { Field, Input, Select } from "./fields";
import Link from "next/link";

/** Name, phone, source: the 20-second lead. Trial date and trainer are optional. */
export function AddLeadForm({ trainers, today }: { trainers?: { id: string; name: string }[]; today: string }) {
  return (
    <ActionForm
      action={addLeadAction}
      submit="Add lead"
      pending="Adding…"
      resetOnOk
      after={(s) => s.memberId ? <p className="text-sm"><Link className="font-semibold text-accent-blue underline-offset-4 hover:underline" href={`/gym/members/${s.memberId}`}>Open their profile</Link></p> : null}
    >
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Name" htmlFor="lead-name">
          <Input id="lead-name" name="name" autoComplete="off" required minLength={2} />
        </Field>
        <Field label="Phone" htmlFor="lead-phone">
          <Input id="lead-phone" name="phone" type="tel" inputMode="tel" autoComplete="off" placeholder="98765 43210" required />
        </Field>
        <Field label="Source" htmlFor="lead-source">
          <Select id="lead-source" name="source" defaultValue="Walk-in">
            {LEAD_SOURCES.map((s) => <option key={s}>{s}</option>)}
          </Select>
        </Field>
        <Field label="Trial from (optional)" htmlFor="lead-trial">
          <Input id="lead-trial" name="trialStartsOn" type="date" min={today} />
        </Field>
        {trainers && (
          <Field label="Trainer (optional)" htmlFor="lead-trainer">
            <Select id="lead-trainer" name="trainerId" defaultValue="">
              <option value="">Not yet</option>
              {trainers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </Select>
          </Field>
        )}
      </div>
    </ActionForm>
  );
}
