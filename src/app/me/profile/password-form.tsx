"use client";
import { useActionState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MEMBER_PASSWORD_MIN } from "@/lib/auth/phone";
import { changePassword, type PasswordState } from "./actions";

export function PasswordForm() {
  const [state, action, pending] = useActionState<PasswordState, FormData>(changePassword, {});
  return (
    <form action={action} className="flex flex-col gap-3" aria-label="Change password">
      <div className="grid gap-2">
        <Label htmlFor="current">Current password</Label>
        <Input id="current" name="current" type="password" autoComplete="current-password" required />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="next">New password</Label>
        <Input id="next" name="next" type="password" autoComplete="new-password" minLength={MEMBER_PASSWORD_MIN} required />
      </div>
      {state.error && <Alert variant="bad">{state.error}</Alert>}
      {state.done && <Alert variant="good">Password changed.</Alert>}
      <Button type="submit" variant="outline" disabled={pending}>{pending ? "Saving…" : "Change password"}</Button>
    </form>
  );
}
