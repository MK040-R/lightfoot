"use client";
import { useActionState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { startGymAction, type StartState } from "./actions";

type FieldProps = { name: string; label: string; hint?: string; state: StartState } & React.ComponentProps<typeof Input>;

function Field({ name, label, hint, state, ...input }: FieldProps) {
  const err = state.errors?.[name]?.[0];
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={name}>{label}</Label>
      <Input id={name} name={name} defaultValue={state.values?.[name]} aria-invalid={err ? true : undefined} aria-describedby={err ? `${name}-err` : hint ? `${name}-hint` : undefined} {...input} />
      {err ? <p id={`${name}-err`} className="text-sm text-bad">{err}</p> : hint ? <p id={`${name}-hint`} className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

/** Owner sign-up: your login, then your gym. Everything else happens in the setup guide. */
export function StartForm({ needsCode }: { needsCode: boolean }) {
  const [state, action, pending] = useActionState<StartState, FormData>(startGymAction, {});
  return (
    <form action={action} className="flex flex-col gap-4" aria-label="Set up your gym" noValidate>
      <fieldset className="grid gap-3">
        <legend className="mb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">Your gym</legend>
        <Field state={state} name="gymName" label="Gym name" placeholder="Iron Republic" autoComplete="organization" required />
        <Field state={state} name="city" label="Area and city" placeholder="Baner, Pune" autoComplete="address-level2" required />
      </fieldset>
      <fieldset className="grid gap-3">
        <legend className="mb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">You, the owner</legend>
        <Field state={state} name="ownerName" label="Your name" autoComplete="name" required />
        <Field state={state} name="phone" label="Mobile number" type="tel" inputMode="tel" autoComplete="tel" placeholder="98765 43210" required />
        <Field state={state} name="email" label="Email" type="email" autoComplete="email" hint="You sign in with this." required />
        <Field state={state} name="password" label="Password" type="password" autoComplete="new-password" hint="At least 8 characters." required />
        {needsCode && <Field state={state} name="code" label="Invite code" autoComplete="off" hint="We give you this when you sign up for the pilot." required />}
      </fieldset>
      {/* Honeypot: hidden from people and screen readers; bots fill it in. */}
      <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label>Website <input name="website" tabIndex={-1} autoComplete="off" /></label>
      </div>
      {state.error && <Alert variant="bad">{state.error}</Alert>}
      <Button type="submit" size="lg" disabled={pending}>{pending ? "Setting up your gym…" : "Create my gym"}</Button>
      <p className="text-xs text-muted-foreground">Free during the pilot. Next you add your prices, team and members, at your pace.</p>
    </form>
  );
}
