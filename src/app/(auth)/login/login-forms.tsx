"use client";
import { useActionState, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { signInMember, signInStaff, type LoginState } from "./actions";

export function LoginForms({ initial, next }: { initial: "staff" | "member"; next?: string }) {
  const [tab, setTab] = useState(initial);
  const [staffState, staffAction, staffPending] = useActionState<LoginState, FormData>(signInStaff, {});
  const [memberState, memberAction, memberPending] = useActionState<LoginState, FormData>(signInMember, {});

  return (
    <div className="flex flex-col gap-5">
      <div role="tablist" aria-label="Sign in as" className="grid grid-cols-2 rounded-lg border bg-muted p-1">
        {(["member", "staff"] as const).map((t) => (
          <button
            key={t}
            role="tab"
            type="button"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={cn("rounded-md py-1.5 text-sm font-semibold text-muted-foreground", tab === t && "bg-card text-foreground shadow-xs")}
          >
            {t === "member" ? "Member" : "Gym staff"}
          </button>
        ))}
      </div>

      {tab === "member" ? (
        <form action={memberAction} className="flex flex-col gap-4" aria-label="Member sign in">
          {next && <input type="hidden" name="next" value={next} />}
          <div className="grid gap-2">
            <Label htmlFor="phone">Phone number</Label>
            <Input id="phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="98765 43210" required />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="member-password">Password</Label>
            <Input id="member-password" name="password" type="password" autoComplete="current-password" required />
          </div>
          {memberState.error && <Alert variant="bad">{memberState.error}</Alert>}
          <Button type="submit" size="lg" disabled={memberPending}>{memberPending ? "Signing in…" : "Sign in"}</Button>
        </form>
      ) : (
        <form action={staffAction} className="flex flex-col gap-4" aria-label="Staff sign in">
          <div className="grid gap-2">
            <Label htmlFor="email">Email</Label>
            <Input id="email" name="email" type="email" autoComplete="email" required />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="staff-password">Password</Label>
            <Input id="staff-password" name="password" type="password" autoComplete="current-password" required />
          </div>
          {staffState.error && <Alert variant="bad">{staffState.error}</Alert>}
          <Button type="submit" size="lg" disabled={staffPending}>{staffPending ? "Signing in…" : "Sign in"}</Button>
        </form>
      )}
    </div>
  );
}
