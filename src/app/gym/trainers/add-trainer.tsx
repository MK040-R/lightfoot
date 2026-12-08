"use client";
import { useState, useTransition } from "react";
import { Check, Copy, RefreshCw, UserPlus } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { addTrainerAction, type TrainerFormInput } from "./actions";
import { BioField, Field, suggestPassword, type FieldErrors } from "./fields";

const EMPTY: TrainerFormInput = { name: "", email: "", password: "", bio: "", specialities: "", ptPrice: "" };

export function AddTrainer({ gymName, startOpen }: { gymName: string; startOpen: boolean }) {
  const [open, setOpen] = useState(startOpen);
  const [f, setF] = useState<TrainerFormInput>(EMPTY);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<{ name: string; email: string; password: string | null } | null>(null);
  const [copied, setCopied] = useState(false);
  const [pending, start] = useTransition();
  const set = (k: keyof TrainerFormInput) => (e: React.ChangeEvent<HTMLInputElement>) => setF((x) => ({ ...x, [k]: e.target.value }));

  if (created) {
    const text = `Hi ${created.name.split(" ")[0]}, your Lightfoot login for ${gymName}:\n${window.location.origin}/login?as=staff\nEmail: ${created.email}${created.password ? `\nPassword: ${created.password}` : "\nPassword: the one you already use for Lightfoot"}`;
    return (
      <Card>
        <Alert variant="good"><Check /><span><b>{created.name} added.</b> Pass these login details on; nothing is emailed to them.</span></Alert>
        <pre className="rounded-xl bg-muted p-3 text-sm whitespace-pre-wrap">{text}</pre>
        <div className="flex flex-wrap gap-2">
          <Button
            onClick={async () => {
              await navigator.clipboard.writeText(text);
              setCopied(true);
            }}
          >
            {copied ? <Check /> : <Copy />} {copied ? "Copied" : "Copy login details"}
          </Button>
          <Button variant="outline" onClick={() => { setCreated(null); setCopied(false); setOpen(true); }}>
            <UserPlus /> Add another trainer
          </Button>
          <Button variant="ghost" onClick={() => { setCreated(null); setOpen(false); }}>Done</Button>
        </div>
      </Card>
    );
  }

  if (!open) {
    return (
      <div>
        <Button onClick={() => { setOpen(true); setF({ ...EMPTY, password: suggestPassword() }); }}>
          <UserPlus /> Add trainer
        </Button>
      </div>
    );
  }

  const submit = () =>
    start(async () => {
      setError(null);
      const res = await addTrainerAction(f);
      if (res.ok) {
        setErrors({});
        setCreated({ name: f.name.trim(), email: f.email.trim().toLowerCase(), password: res.reusedLogin ? null : f.password });
        setF(EMPTY);
      } else {
        setErrors(res.errors ?? {});
        setError(res.error ?? null);
      }
    });

  return (
    <Card>
      <div>
        <div className="font-semibold">Add a trainer</div>
        <p className="text-sm text-muted-foreground">They sign in with this email and password. Trainers see only the members assigned to them.</p>
      </div>
      <form
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="t-name" label="Name" value={f.name} onChange={set("name")} errors={errors.name} required autoComplete="off" />
          <Field id="t-email" label="Email" type="email" value={f.email} onChange={set("email")} errors={errors.email} required autoComplete="off" />
        </div>
        <div className="grid gap-2">
          <div className="flex items-end gap-2">
            <div className="flex-1">
              <Field id="t-password" label="Starting password" value={f.password} onChange={set("password")} errors={errors.password} required autoComplete="new-password" hint="At least 8 characters. You'll copy it to send to them." />
            </div>
            <Button type="button" variant="outline" size="icon" className="mb-6" aria-label="Suggest another password" onClick={() => setF((x) => ({ ...x, password: suggestPassword() }))}>
              <RefreshCw />
            </Button>
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="t-spec" label="Specialities" placeholder="Strength, fat loss, mobility" value={f.specialities} onChange={set("specialities")} errors={errors.specialities} hint="Separate with commas." />
          <Field id="t-price" label="PT price per session (₹)" inputMode="numeric" placeholder="800" value={f.ptPrice} onChange={set("ptPrice")} errors={errors.ptPrice} hint="Leave blank if they don't do PT." />
        </div>
        <BioField value={f.bio} onChange={(v) => setF((x) => ({ ...x, bio: v }))} errors={errors.bio} />
        {error && <Alert variant="bad">{error}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
          <Button type="submit" disabled={pending}>{pending ? "Adding…" : "Add trainer"}</Button>
        </div>
      </form>
    </Card>
  );
}
