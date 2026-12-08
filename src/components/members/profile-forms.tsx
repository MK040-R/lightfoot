"use client";
import { useState } from "react";
import { Copy, MessageCircle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  addFollowUpAction, assignTrainerAction, bookTrialAction, closeLeadAction, resetPasswordAction, updateDetailsAction,
} from "@/app/gym/members/actions";
import { CLOSE_REASONS, LEAD_SOURCES } from "@/lib/members/options";
import { suggestPassword } from "@/lib/members/password";
import { formatPhone } from "@/lib/members/format";
import { ActionForm } from "./action-form";
import { Field, Input, Select } from "./fields";

const Hidden = ({ id }: { id: string }) => <input type="hidden" name="memberId" value={id} />;

export function BookTrialForm({ memberId, start, end, today, moving }: { memberId: string; start: string; end: string; today: string; moving: boolean }) {
  return (
    <ActionForm action={bookTrialAction} submit={moving ? "Move trial" : "Book trial"} pending="Booking…">
      <Hidden id={memberId} />
      <div className="grid grid-cols-2 gap-3">
        <Field label="First day" htmlFor="trial-start"><Input id="trial-start" name="start" type="date" defaultValue={start} min={today} required /></Field>
        <Field label="Last day" htmlFor="trial-end"><Input id="trial-end" name="end" type="date" defaultValue={end} min={today} /></Field>
      </div>
    </ActionForm>
  );
}

export function CloseLeadForm({ memberId }: { memberId: string }) {
  return (
    <ActionForm action={closeLeadAction} submit="Close lead" pending="Closing…" variant="outline">
      <Hidden id={memberId} />
      <Field label="Why?" htmlFor="close-reason">
        <Select id="close-reason" name="reason" defaultValue="" required>
          <option value="" disabled>Pick a reason</option>
          {CLOSE_REASONS.map((r) => <option key={r}>{r}</option>)}
        </Select>
      </Field>
    </ActionForm>
  );
}

export function AssignTrainerForm({ memberId, current, trainers }: { memberId: string; current: string | null; trainers: { id: string; name: string }[] }) {
  return (
    <ActionForm action={assignTrainerAction} submit="Save trainer" variant="outline" size="sm">
      <Hidden id={memberId} />
      <Field label="Trainer" htmlFor="assign-trainer">
        <Select id="assign-trainer" name="trainerId" defaultValue={current ?? "none"}>
          <option value="none">No trainer</option>
          {trainers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </Select>
      </Field>
    </ActionForm>
  );
}

export function DetailsForm({ memberId, name, phone, source }: { memberId: string; name: string; phone: string; source: string | null }) {
  const sources: string[] = [...LEAD_SOURCES];
  if (source && !sources.includes(source)) sources.unshift(source);
  return (
    <ActionForm action={updateDetailsAction} submit="Save details" variant="outline" size="sm">
      <Hidden id={memberId} />
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Name" htmlFor="d-name"><Input id="d-name" name="name" defaultValue={name} required /></Field>
        <Field label="Phone" htmlFor="d-phone"><Input id="d-phone" name="phone" type="tel" defaultValue={formatPhone(phone)} required /></Field>
        <Field label="Source" htmlFor="d-source">
          <Select id="d-source" name="source" defaultValue={source ?? ""}>
            <option value="">Not recorded</option>
            {sources.map((s) => <option key={s}>{s}</option>)}
          </Select>
        </Field>
      </div>
    </ActionForm>
  );
}

export function AddFollowUpForm({ memberId, defaultDay, today }: { memberId: string; defaultDay: string; today: string }) {
  return (
    <ActionForm action={addFollowUpAction} submit="Add follow-up" variant="outline" size="sm" resetOnOk>
      <Hidden id={memberId} />
      <div className="grid gap-3 sm:grid-cols-[10rem_1fr]">
        <Field label="Day" htmlFor="fu-day"><Input id="fu-day" name="day" type="date" defaultValue={defaultDay} min={today} required /></Field>
        <Field label="Note (optional)" htmlFor="fu-note"><Input id="fu-note" name="note" maxLength={200} placeholder="e.g. Call after 6 pm" /></Field>
      </div>
    </ActionForm>
  );
}

/**
 * Set or reset a member's password (members sign in with phone + password; no codes yet).
 * The trainer reads it out or sends it on WhatsApp; it is shown once and not stored by us.
 */
export function ResetPasswordForm({ memberId, hasLogin, suggestion }: { memberId: string; hasLogin: boolean; suggestion: string }) {
  const [pw, setPw] = useState(suggestion);
  const [copied, setCopied] = useState(false);
  return (
    <ActionForm
      action={resetPasswordAction}
      submit={hasLogin ? "Reset password" : "Create login"}
      pending="Saving…"
      variant="outline"
      size="sm"
      hideOk
      after={(s) => s.password ? (
        <div className="grid gap-2 rounded-xl bg-good-soft p-3 text-sm text-good" role="status">
          <div><b>{s.ok}</b> Give the member this password. It won&apos;t be shown again.</div>
          <div className="flex flex-wrap items-center gap-2">
            <code className="rounded-md bg-card px-2 py-1 text-base font-semibold text-foreground">{s.password}</code>
            <Button type="button" variant="outline" size="sm" onClick={() => { void navigator.clipboard?.writeText(s.password!); setCopied(true); }}>
              <Copy /> {copied ? "Copied" : "Copy"}
            </Button>
            {s.shareLink && (
              <Button asChild variant="outline" size="sm">
                <a href={s.shareLink} target="_blank" rel="noreferrer"><MessageCircle /> Send on WhatsApp</a>
              </Button>
            )}
          </div>
        </div>
      ) : null}
    >
      <input type="hidden" name="memberId" value={memberId} />
      <Field label={hasLogin ? "New password" : "Password"} htmlFor="new-pw" hint="At least 6 characters. Suggested one is easy to read out.">
        <div className="flex gap-2">
          <Input id="new-pw" name="password" value={pw} onChange={(e) => setPw(e.target.value)} minLength={6} required autoComplete="off" />
          <Button type="button" variant="ghost" size="icon" aria-label="Suggest another" onClick={() => setPw(suggestPassword())}><RefreshCw /></Button>
        </div>
      </Field>
    </ActionForm>
  );
}
