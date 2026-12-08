"use client";
import Link from "next/link";
import { useActionState, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MEMBER_PASSWORD_MIN } from "@/lib/auth/phone";
import { joinSignedInAction, signUpAction, type JoinState } from "./actions";

export function JoinForm({ slug }: { slug: string }) {
  const [state, action, pending] = useActionState<JoinState, FormData>(signUpAction.bind(null, slug), {});
  const [show, setShow] = useState(false);
  const signIn = `/login?as=member&next=${encodeURIComponent(`/join/${slug}`)}`;
  return (
    <form action={action} className="flex flex-col gap-4" aria-label="Create your account">
      <div className="grid gap-2">
        <Label htmlFor="name">Your name</Label>
        <Input id="name" name="name" autoComplete="name" required maxLength={80} />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="phone">Phone number</Label>
        <Input id="phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="98765 43210" required />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="password">Choose a password</Label>
        <div className="relative">
          <Input id="password" name="password" type={show ? "text" : "password"} autoComplete="new-password" minLength={MEMBER_PASSWORD_MIN} required className="pr-11" />
          <button type="button" onClick={() => setShow((s) => !s)} className="absolute inset-y-0 right-0 grid w-11 place-items-center text-muted-foreground" aria-label={show ? "Hide password" : "Show password"}>
            {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        </div>
        <p className="text-xs text-muted-foreground">At least {MEMBER_PASSWORD_MIN} characters. You&apos;ll sign in with your phone number and this password.</p>
      </div>
      {state.error && (
        <Alert variant="bad">
          {state.error}
          {state.reason === "has_login" && <> <Link href={signIn} className="font-semibold underline">Sign in</Link></>}
        </Alert>
      )}
      <Button type="submit" size="lg" disabled={pending}>{pending ? "Setting up…" : "Create my account"}</Button>
      <p className="text-center text-sm text-muted-foreground">
        Already have a Lightfoot login? <Link href={signIn} className="font-semibold text-brand underline-offset-4 hover:underline">Sign in</Link>
      </p>
    </form>
  );
}

export function JoinSignedIn({ slug, gymName }: { slug: string; gymName: string }) {
  const [state, action, pending] = useActionState<JoinState, FormData>(() => joinSignedInAction(slug), {});
  return (
    <form action={action} className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">You&apos;re signed in. Join {gymName} with the same login.</p>
      {state.error && <Alert variant="bad">{state.error}</Alert>}
      <Button type="submit" size="lg" disabled={pending}>{pending ? "Joining…" : `Join ${gymName}`}</Button>
    </form>
  );
}
