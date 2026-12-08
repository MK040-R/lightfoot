"use client";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export type FieldErrors = Partial<Record<string, string[]>>;

export function Field({
  id, label, hint, errors, ...props
}: { id: string; label: string; hint?: string; errors?: string[] } & React.ComponentProps<typeof Input>) {
  return (
    <div className="grid content-start gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} aria-invalid={!!errors?.length} aria-describedby={hint ? `${id}-hint` : undefined} {...props} />
      {hint && <p id={`${id}-hint`} className="text-xs text-muted-foreground">{hint}</p>}
      {errors?.length ? <p className="text-xs font-medium text-bad">{errors[0]}</p> : null}
    </div>
  );
}

export function BioField({ value, onChange, errors }: { value: string; onChange: (v: string) => void; errors?: string[] }) {
  return (
    <div className="grid content-start gap-2">
      <Label htmlFor="t-bio">Short bio</Label>
      <textarea
        id="t-bio"
        rows={3}
        maxLength={500}
        className="min-h-20 w-full rounded-lg border border-input bg-card px-3 py-2 text-base outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/40 md:text-sm"
        placeholder="8 years coaching, strength and fat loss. Shown to members choosing a PT trainer."
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      {errors?.length ? <p className="text-xs font-medium text-bad">{errors[0]}</p> : null}
    </div>
  );
}

/** A starting password that is easy to read out or type: no 0/O, 1/l. */
export function suggestPassword() {
  const chars = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const buf = new Uint32Array(10);
  crypto.getRandomValues(buf);
  return Array.from(buf, (n) => chars[n % chars.length]).join("");
}
