"use client";
import { useState, useTransition } from "react";
import { Copy, LocateFixed, Plus, X } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DAYS, DAY_LABEL, type Hours } from "@/lib/gym-setup/hours";
import { saveProfileAction } from "./actions";

type Form = { name: string; address: string; phone: string; latitude: string; longitude: string; hours: Hours };
type Errors = Partial<Record<string, string[]>>;

function FieldError({ errors }: { errors?: string[] }) {
  return errors?.length ? <p className="text-xs font-medium text-bad">{errors[0]}</p> : null;
}

export function ProfileForm({ initial, hoursSet }: { initial: Form; hoursSet: boolean }) {
  const [f, setF] = useState<Form>(initial);
  const [errors, setErrors] = useState<Errors>({});
  const [msg, setMsg] = useState<{ tone: "good" | "bad"; text: string } | null>(null);
  const [locating, setLocating] = useState(false);
  const [pending, start] = useTransition();
  const set = (k: keyof Form, v: string) => setF((x) => ({ ...x, [k]: v }));
  const setDay = (d: keyof Hours, ranges: Hours[keyof Hours]) => setF((x) => ({ ...x, hours: { ...x.hours, [d]: ranges } }));

  const locate = () => {
    if (!navigator.geolocation) return setMsg({ tone: "bad", text: "This browser can't share its location. Type the numbers instead." });
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setLocating(false);
        setF((x) => ({ ...x, latitude: p.coords.latitude.toFixed(6), longitude: p.coords.longitude.toFixed(6) }));
        setMsg({ tone: "good", text: `Location filled in (accurate to about ${Math.round(p.coords.accuracy)} m). Press Save to keep it.` });
      },
      () => {
        setLocating(false);
        setMsg({ tone: "bad", text: "Couldn't get the location. Allow location for this site, or type the numbers." });
      },
      { enableHighAccuracy: true, timeout: 15000 },
    );
  };

  const save = () =>
    start(async () => {
      setMsg(null);
      const res = await saveProfileAction(f);
      if (res.ok) {
        setErrors({});
        setMsg({ tone: "good", text: "Saved" });
      } else {
        setErrors(res.errors);
        setMsg({ tone: "bad", text: "Some details need fixing" });
      }
    });

  const hoursError = errors.hours;

  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <Card>
        <div className="font-semibold">Gym details</div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid content-start gap-2">
            <Label htmlFor="g-name">Gym name</Label>
            <Input id="g-name" value={f.name} onChange={(e) => set("name", e.target.value)} aria-invalid={!!errors.name} required />
            <FieldError errors={errors.name} />
          </div>
          <div className="grid content-start gap-2">
            <Label htmlFor="g-phone">Contact number</Label>
            <Input id="g-phone" type="tel" inputMode="tel" placeholder="98765 43210" value={f.phone} onChange={(e) => set("phone", e.target.value)} aria-invalid={!!errors.phone} />
            <p className="text-xs text-muted-foreground">Shown on member reports.</p>
            <FieldError errors={errors.phone} />
          </div>
        </div>
        <div className="grid content-start gap-2">
          <Label htmlFor="g-address">Address</Label>
          <Input id="g-address" placeholder="Area and city, e.g. Baner, Pune" value={f.address} onChange={(e) => set("address", e.target.value)} />
          <FieldError errors={errors.address} />
        </div>
      </Card>

      <Card>
        <div>
          <div className="font-semibold">Location</div>
          <p className="text-sm text-muted-foreground">Used later for check-in: members within about 150 m of this point count as in the gym. Easiest is to press the button while standing inside the gym.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid content-start gap-2">
            <Label htmlFor="g-lat">Latitude</Label>
            <Input id="g-lat" inputMode="decimal" placeholder="18.559" value={f.latitude} onChange={(e) => set("latitude", e.target.value)} aria-invalid={!!errors.latitude} />
            <FieldError errors={errors.latitude} />
          </div>
          <div className="grid content-start gap-2">
            <Label htmlFor="g-lng">Longitude</Label>
            <Input id="g-lng" inputMode="decimal" placeholder="73.786" value={f.longitude} onChange={(e) => set("longitude", e.target.value)} aria-invalid={!!errors.longitude} />
            <FieldError errors={errors.longitude} />
          </div>
        </div>
        <div>
          <Button type="button" variant="outline" onClick={locate} disabled={locating}>
            <LocateFixed /> {locating ? "Finding you…" : "Use where I am now"}
          </Button>
        </div>
      </Card>

      <Card>
        <div>
          <div className="font-semibold">Opening hours</div>
          <p className="text-sm text-muted-foreground">
            {hoursSet ? "Up to two shifts a day." : "Not saved yet. We've filled in common hours; change them and press Save."}
          </p>
        </div>
        <ul className="divide-y" aria-label="Opening hours">
          {DAYS.map((d) => {
            const ranges = f.hours[d];
            return (
              <li key={d} className="grid gap-2 py-3 sm:grid-cols-[9rem_1fr] sm:items-start">
                <div className="flex items-center justify-between gap-3 sm:min-h-9 sm:flex-col sm:items-start sm:justify-center sm:gap-0.5">
                  <span className="text-sm font-semibold">{DAY_LABEL[d]}</span>
                  <label className="flex items-center gap-1.5 text-sm">
                    <input type="checkbox" checked={ranges.length > 0} onChange={(e) => setDay(d, e.target.checked ? [["06:00", "21:00"]] : [])} aria-label={`Open on ${DAY_LABEL[d]}`} />
                    Open
                  </label>
                </div>
                <div className="grid content-start gap-2">
                  {ranges.map(([a, b], i) => (
                    <div key={i} className="flex items-center gap-2">
                      <Input type="time" className="h-9 min-w-0 flex-1 sm:max-w-40" value={a} aria-label={`${DAY_LABEL[d]} shift ${i + 1} opens`} onChange={(e) => setDay(d, ranges.map((r, j) => (j === i ? [e.target.value, r[1]] : r)) as Hours[typeof d])} />
                      <span className="text-sm text-muted-foreground">to</span>
                      <Input type="time" className="h-9 min-w-0 flex-1 sm:max-w-40" value={b} aria-label={`${DAY_LABEL[d]} shift ${i + 1} closes`} onChange={(e) => setDay(d, ranges.map((r, j) => (j === i ? [r[0], e.target.value] : r)) as Hours[typeof d])} />
                      {ranges.length === 2 ? (
                        <Button type="button" variant="ghost" size="icon" aria-label={`Remove ${DAY_LABEL[d]} shift ${i + 1}`} onClick={() => setDay(d, ranges.filter((_, j) => j !== i) as Hours[typeof d])}>
                          <X />
                        </Button>
                      ) : (
                        <span className="size-9 shrink-0" aria-hidden />
                      )}
                    </div>
                  ))}
                  {ranges.length === 1 && (
                    <div>
                      <Button type="button" variant="ghost" size="sm" onClick={() => setDay(d, [...ranges, ["17:00", "22:00"]] as Hours[typeof d])}>
                        <Plus /> Second shift
                      </Button>
                    </div>
                  )}
                  {ranges.length === 0 && <span className="text-sm text-muted-foreground">Closed</span>}
                </div>
              </li>
            );
          })}
        </ul>
        <div>
          <Button type="button" variant="outline" size="sm" onClick={() => setF((x) => ({ ...x, hours: Object.fromEntries(DAYS.map((k) => [k, k === "sun" ? x.hours.sun : x.hours.mon])) as Hours }))}>
            <Copy /> Copy Monday to Tuesday-Saturday
          </Button>
        </div>
        {hoursError && <Alert variant="bad">{hoursError[0]}</Alert>}
      </Card>

      <div className="flex items-center justify-end gap-3">
        {msg && <span role="status" className={msg.tone === "good" ? "text-sm font-semibold text-good" : "text-sm font-semibold text-bad"}>{msg.text}</span>}
        <Button type="submit" size="lg" disabled={pending}>{pending ? "Saving…" : "Save"}</Button>
      </div>
    </form>
  );
}
