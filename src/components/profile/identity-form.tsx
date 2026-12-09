"use client";
import { ActionForm } from "@/components/members/action-form";
import { Field, Input, Select } from "@/components/members/fields";
import { GENDERS, RELATIONS, type Emergency } from "@/lib/profile/identity";
import type { FormState } from "@/app/gym/members/actions";

type Action = (prev: FormState, form: FormData) => Promise<FormState>;

/** Date of birth, gender, emergency contact. Same form for the trainer and for the member. */
export function IdentityForm({
  action, memberId, dateOfBirth, gender, emergency, today, self,
}: {
  action: Action;
  memberId?: string;
  dateOfBirth: string | null;
  gender: string | null;
  emergency: Emergency | null;
  today: string;
  self?: boolean;
}) {
  const relations: string[] = [...RELATIONS];
  if (emergency?.relation && !relations.includes(emergency.relation)) relations.unshift(emergency.relation);
  return (
    <ActionForm action={action} submit="Save" variant="outline" size="sm">
      {memberId && <input type="hidden" name="memberId" value={memberId} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Date of birth" htmlFor="id-dob"><Input id="id-dob" name="dateOfBirth" type="date" max={today} defaultValue={dateOfBirth ?? ""} /></Field>
        <Field label="Gender" htmlFor="id-gender">
          <Select id="id-gender" name="gender" defaultValue={gender ?? ""}>
            <option value="">Not given</option>
            {GENDERS.map((g) => <option key={g.key} value={g.key}>{g.label}</option>)}
          </Select>
        </Field>
      </div>
      <fieldset className="grid gap-3">
        <legend className="mb-1 text-sm font-semibold">Emergency contact</legend>
        <p className="-mt-2 text-xs text-muted-foreground">
          {self ? "Who should the gym call if you feel unwell during a session?" : "Who the gym calls if they feel unwell during a session."}
        </p>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Name" htmlFor="id-ec-name"><Input id="id-ec-name" name="emergencyName" maxLength={80} defaultValue={emergency?.name ?? ""} /></Field>
          <Field label="Phone" htmlFor="id-ec-phone"><Input id="id-ec-phone" name="emergencyPhone" type="tel" defaultValue={emergency?.phone.replace(/^\+91/, "") ?? ""} /></Field>
          <Field label="Relation" htmlFor="id-ec-rel">
            <Select id="id-ec-rel" name="emergencyRelation" defaultValue={emergency?.relation ?? ""}>
              <option value="">Not given</option>
              {relations.map((r) => <option key={r}>{r}</option>)}
            </Select>
          </Field>
        </div>
      </fieldset>
    </ActionForm>
  );
}
