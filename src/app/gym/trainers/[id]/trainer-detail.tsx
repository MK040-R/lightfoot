"use client";
import { useState, useTransition } from "react";
import { KeyRound, Power } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { resetTrainerPasswordAction, setTrainerActiveAction, updateTrainerAction } from "../actions";
import { BioField, Field, suggestPassword, type FieldErrors } from "../fields";

type T = { id: string; hasLogin: boolean; active: boolean; members: number; name: string; bio: string; specialities: string; ptPrice: string };

export function TrainerDetail({ trainer }: { trainer: T }) {
  const [f, setF] = useState({ name: trainer.name, bio: trainer.bio, specialities: trainer.specialities, ptPrice: trainer.ptPrice });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [saved, setSaved] = useState<string | null>(null);
  const [pw, setPw] = useState("");
  const [pwMsg, setPwMsg] = useState<{ tone: "good" | "bad"; text: string } | null>(null);
  const [active, setActive] = useState(trainer.active);
  const [hasLogin, setHasLogin] = useState(trainer.hasLogin);
  const [confirmOff, setConfirmOff] = useState(false);
  const [pending, start] = useTransition();
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF((x) => ({ ...x, [k]: e.target.value }));

  return (
    <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
      <Card>
        <div className="font-semibold">Profile</div>
        <p className="-mt-2 text-sm text-muted-foreground">Members see this when they pick a PT trainer.</p>
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              setSaved(null);
              const res = await updateTrainerAction(trainer.id, f);
              if (res.ok) { setErrors({}); setSaved("Saved"); } else setErrors(res.errors ?? {});
            });
          }}
        >
          <Field id="t-name" label="Name" value={f.name} onChange={set("name")} errors={errors.name} required />
          <Field id="t-spec" label="Specialities" value={f.specialities} onChange={set("specialities")} errors={errors.specialities} hint="Separate with commas." />
          <Field id="t-price" label="PT price per session (₹)" inputMode="numeric" value={f.ptPrice} onChange={set("ptPrice")} errors={errors.ptPrice} hint="Leave blank if they don't do PT." />
          <BioField value={f.bio} onChange={(v) => setF((x) => ({ ...x, bio: v }))} errors={errors.bio} />
          <div className="flex items-center justify-end gap-3">
            {saved && <span role="status" className="text-sm font-semibold text-good">{saved}</span>}
            <Button type="submit" disabled={pending}>Save profile</Button>
          </div>
        </form>
      </Card>

      <div className="grid gap-4">
        <Card>
          <div className="flex items-center gap-2 font-semibold"><KeyRound className="size-4" /> {hasLogin ? "Reset password" : "Give login"}</div>
          <p className="-mt-2 text-sm text-muted-foreground">
            {hasLogin
              ? "If they forgot it. Give them the new one yourself; nothing is emailed."
              : `${trainer.name.split(" ")[0]} can't sign in yet. Set a password and pass it on; they sign in with their email. Nothing is emailed.`}
          </p>
          <form
            className="flex items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              start(async () => {
                setPwMsg(null);
                const res = await resetTrainerPasswordAction(trainer.id, pw);
                if (res.ok) {
                  setHasLogin(true);
                  setPwMsg({ tone: "good", text: res.created ? `Login ready. They sign in with their email and password: ${pw}` : `Done. New password: ${pw}` });
                } else setPwMsg({ tone: "bad", text: res.error ?? res.errors?.password?.[0] ?? "Couldn't save it" });
              });
            }}
          >
            <div className="flex-1">
              <Field id="t-newpw" label={hasLogin ? "New password" : "Password"} value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" required />
            </div>
            <Button type="button" variant="outline" onClick={() => setPw(suggestPassword())}>Suggest</Button>
            <Button type="submit" disabled={pending || pw.length < 8}>{hasLogin ? "Reset" : "Give login"}</Button>
          </form>
          {pwMsg && <Alert variant={pwMsg.tone}>{pwMsg.text}</Alert>}
        </Card>

        <Card>
          <div className="flex items-center gap-2 font-semibold"><Power className="size-4" /> {active ? "Turn off access" : "Turned off"}</div>
          {active ? (
            <>
              <p className="-mt-2 text-sm text-muted-foreground">For someone who has left. They can&apos;t sign in to this gym any more. Their history stays.</p>
              {trainer.members > 0 && (
                <Alert variant="warn">{trainer.members} member{trainer.members === 1 ? " is" : "s are"} assigned to {trainer.name.split(" ")[0]}. Move them to another trainer from Members, or they&apos;ll only be visible to you.</Alert>
              )}
              {confirmOff ? (
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="destructive"
                    disabled={pending}
                    onClick={() => start(async () => { const r = await setTrainerActiveAction(trainer.id, false); if (r.ok) { setActive(false); setConfirmOff(false); } })}
                  >
                    Yes, turn off {trainer.name.split(" ")[0]}
                  </Button>
                  <Button variant="ghost" onClick={() => setConfirmOff(false)}>Cancel</Button>
                </div>
              ) : (
                <div><Button variant="outline" onClick={() => setConfirmOff(true)}>Turn off access</Button></div>
              )}
            </>
          ) : (
            <>
              <p className="-mt-2 text-sm text-muted-foreground">They can&apos;t sign in to this gym. Turn them back on if they return.</p>
              <div>
                <Button disabled={pending} onClick={() => start(async () => { const r = await setTrainerActiveAction(trainer.id, true); if (r.ok) setActive(true); })}>
                  Turn back on
                </Button>
              </div>
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
