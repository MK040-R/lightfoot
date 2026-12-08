"use client";
import { useActionState, useEffect, useRef, useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { FormState } from "@/app/gym/members/actions";

type Action = (prev: FormState, form: FormData) => Promise<FormState>;

/**
 * A form bound to a server action, with its error or success line. Fields keep their values
 * on an error (React would otherwise reset them); `resetOnOk` clears them after a success.
 */
export function ActionForm({
  action, submit, pending: pendingLabel = "Saving…", children, className, resetOnOk, variant = "default", size, hideOk, after,
}: {
  action: Action;
  submit: React.ReactNode;
  pending?: string;
  children?: React.ReactNode;
  className?: string;
  resetOnOk?: boolean;
  variant?: "default" | "outline" | "ghost" | "secondary" | "destructive";
  size?: "default" | "sm" | "lg";
  hideOk?: boolean;
  after?: (state: FormState) => React.ReactNode;
}) {
  const [state, formAction] = useActionState(action, {});
  const [pending, start] = useTransition();
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (resetOnOk && state.ok) ref.current?.reset();
  }, [state.n, state.ok, resetOnOk]);
  return (
    <form
      ref={ref}
      className={cn("flex flex-col gap-3", className)}
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        start(() => formAction(fd));
      }}
    >
      {children}
      {state.error && <Alert variant="bad">{state.error}</Alert>}
      {state.ok && !hideOk && <Alert variant="good">{state.ok}</Alert>}
      {after?.(state)}
      <div>
        <Button type="submit" variant={variant} size={size} disabled={pending}>
          {pending ? pendingLabel : submit}
        </Button>
      </div>
    </form>
  );
}

/** A one-button form (Done, Reopen, Mark joined). Errors show beside the button. */
export function ActionButton({
  action, fields, children, variant = "outline", size = "sm", pending: pendingLabel = "…",
}: {
  action: Action;
  fields: Record<string, string>;
  children: React.ReactNode;
  variant?: "default" | "outline" | "ghost" | "secondary";
  size?: "default" | "sm";
  pending?: string;
}) {
  const [state, formAction] = useActionState(action, {});
  const [pending, start] = useTransition();
  return (
    <form
      className="inline-flex items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        start(() => formAction(fd));
      }}
    >
      {Object.entries(fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <Button type="submit" variant={variant} size={size} disabled={pending}>{pending ? pendingLabel : children}</Button>
      {state.error && <span role="alert" className="text-xs text-bad">{state.error}</span>}
    </form>
  );
}
