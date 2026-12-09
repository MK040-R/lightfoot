"use client";
import { useMemo, useRef, useState, useTransition } from "react";
import { Check, Globe, ImageUp, Trash2 } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { GymMark, PoweredBy, type MarkProps } from "@/components/brand/gym-mark";
import { LIGHTFOOT_GREEN, SWATCHES, monogram, normalizeHex, palette } from "@/lib/brand/color";
import { cn } from "@/lib/utils";
import { saveBrandAction, setLogoAction } from "../actions";

type Form = { displayName: string; brandColor: string };
type Logo = { url: string | null; tone: "dark" | "light" };

const MAX_SIDE = 512;

/**
 * Turn whatever image the owner picked into a PNG of at most 512 px, and tell whether it's a light
 * logo (meant for dark backgrounds) or a dark one, from the average brightness of its visible pixels.
 */
async function prepareLogo(file: File): Promise<{ blob: Blob; tone: "dark" | "light"; url: string }> {
  const src = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, fail) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => fail(new Error("unreadable"));
      i.src = src;
    });
    const w0 = img.naturalWidth || 512, h0 = img.naturalHeight || 512;
    const scale = Math.min(1, MAX_SIDE / Math.max(w0, h0));
    const w = Math.max(1, Math.round(w0 * scale)), h = Math.max(1, Math.round(h0 * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const g = canvas.getContext("2d")!;
    g.drawImage(img, 0, 0, w, h);
    const px = g.getImageData(0, 0, w, h).data;
    let sum = 0, n = 0, opaque = 0;
    for (let i = 0; i < px.length; i += 16) {
      const a = px[i + 3]! / 255;
      if (a < 0.5) continue;
      opaque++;
      sum += (0.2126 * px[i]! + 0.7152 * px[i + 1]! + 0.0722 * px[i + 2]!) / 255;
      n++;
    }
    // A logo with a solid background (a JPEG, say) is shown as it is, on a white tile: call it dark.
    const transparent = opaque < px.length / 16 * 0.9;
    const tone = transparent && n && sum / n > 0.72 ? "light" : "dark";
    const blob = await new Promise<Blob>((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error("encode"))), "image/png"));
    return { blob, tone, url: URL.createObjectURL(blob) };
  } finally {
    URL.revokeObjectURL(src);
  }
}

export function BrandForm({ gymName, initial, logo: initialLogo, address, addressLive }: {
  gymName: string;
  initial: Form;
  logo: Logo;
  address: string;
  addressLive: boolean;
}) {
  const [f, setF] = useState<Form>(initial);
  const [logo, setLogo] = useState<Logo>(initialLogo);
  const [errors, setErrors] = useState<Partial<Record<string, string[]>>>({});
  const [msg, setMsg] = useState<{ tone: "good" | "bad"; text: string } | null>(null);
  const [logoMsg, setLogoMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [uploading, startUpload] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);

  const hex = normalizeHex(f.brandColor);
  const p = useMemo(() => palette(hex ?? LIGHTFOOT_GREEN), [hex]);
  const shortName = f.displayName.trim() || gymName;
  const mark: MarkProps = { name: shortName, logoUrl: logo.url, logoTone: logo.tone, monogram: monogram(shortName), vivid: p.vivid, onVivid: p.onVivid };

  const save = () =>
    start(async () => {
      setMsg(null);
      const res = await saveBrandAction(f);
      if (res.ok) {
        setErrors({});
        setMsg({ tone: "good", text: "Saved. Members see it next time they open the app." });
      } else {
        setErrors(res.errors);
        setMsg({ tone: "bad", text: "Some details need fixing" });
      }
    });

  const pick = (file: File | undefined) => {
    if (!file) return;
    setLogoMsg(null);
    startUpload(async () => {
      let prepared;
      try {
        prepared = await prepareLogo(file);
      } catch {
        setLogoMsg("Couldn't read that image. Use a PNG, JPEG, WebP or SVG.");
        return;
      }
      const form = new FormData();
      form.set("logo", new File([prepared.blob], "logo.png", { type: "image/png" }));
      form.set("tone", prepared.tone);
      const res = await setLogoAction(form);
      if (res.ok) setLogo({ url: prepared.url, tone: prepared.tone });
      else setLogoMsg(res.error);
    });
  };

  const removeLogo = () =>
    startUpload(async () => {
      const res = await setLogoAction(new FormData());
      if (res.ok) setLogo({ url: null, tone: "dark" });
    });

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_340px] lg:items-start">
      <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <Card>
          <div>
            <div className="font-semibold">Logo</div>
            <p className="text-sm text-muted-foreground">On the member app, the home-screen icon, sign-up and check-in pages, and your QR posters. A square logo on a see-through background looks best.</p>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <GymMark mark={mark} size={72} />
            <div className="flex flex-wrap gap-2">
              <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="sr-only" id="b-logo" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />
              <Button type="button" variant="outline" disabled={uploading} onClick={() => fileRef.current?.click()}>
                <ImageUp /> {uploading ? "Uploading…" : logo.url ? "Change logo" : "Upload logo"}
              </Button>
              {logo.url && (
                <Button type="button" variant="ghost" disabled={uploading} onClick={removeLogo}>
                  <Trash2 /> Remove
                </Button>
              )}
            </div>
          </div>
          {!logo.url && <p className="text-xs text-muted-foreground">No logo yet, so we show your initials ({mark.monogram}) on your colour.</p>}
          {logoMsg && <Alert variant="bad">{logoMsg}</Alert>}
        </Card>

        <Card>
          <div>
            <div className="font-semibold">Colour</div>
            <p className="text-sm text-muted-foreground">Used for the app&apos;s header, buttons and your sidebar.</p>
          </div>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Brand colour">
            {SWATCHES.map((c) => {
              const on = hex === c;
              return (
                <button
                  key={c}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  aria-label={c}
                  onClick={() => setF((x) => ({ ...x, brandColor: c }))}
                  className={cn("grid size-9 place-items-center rounded-full ring-offset-2 transition", on ? "ring-2 ring-foreground" : "hover:scale-105")}
                  style={{ background: c }}
                >
                  {on && <Check className="size-4 text-white" />}
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <div className="grid gap-2">
              <Label htmlFor="b-color">Your exact colour</Label>
              <div className="flex items-center gap-2">
                <input type="color" aria-label="Colour picker" value={hex ?? LIGHTFOOT_GREEN} onChange={(e) => setF((x) => ({ ...x, brandColor: e.target.value }))} className="h-9 w-12 cursor-pointer rounded-md border bg-card p-1" />
                <Input id="b-color" className="w-32 font-mono" placeholder="#C2410C" value={f.brandColor} onChange={(e) => setF((x) => ({ ...x, brandColor: e.target.value }))} aria-invalid={!!errors.brandColor} />
              </div>
            </div>
          </div>
          {errors.brandColor && <p className="text-xs font-medium text-bad">{errors.brandColor[0]}</p>}
          {hex && p.adjusted && (
            <Alert variant="warn">
              This colour is light, so white text on it is hard to read. We use a slightly deeper shade{" "}
              <span className="inline-block size-3 rounded-sm align-middle" style={{ background: p.brand }} /> for buttons and text, and your exact colour for the header.
            </Alert>
          )}
        </Card>

        <Card>
          <div className="grid gap-2">
            <Label htmlFor="b-name">Name on the app</Label>
            <Input id="b-name" placeholder={gymName} maxLength={24} value={f.displayName} onChange={(e) => setF((x) => ({ ...x, displayName: e.target.value }))} aria-invalid={!!errors.displayName} />
            <p className="text-xs text-muted-foreground">A short version of &ldquo;{gymName}&rdquo; for the header and under the home-screen icon. Leave empty to use the full name.</p>
            {errors.displayName && <p className="text-xs font-medium text-bad">{errors.displayName[0]}</p>}
          </div>
          <div className="flex items-start gap-2 rounded-lg bg-muted p-3 text-sm">
            <Globe className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
            <div>
              <div>Your members&apos; web address: <b className="font-mono text-[13px]">{address}</b></div>
              <div className="text-xs text-muted-foreground">{addressLive ? "Live. Your QR posters point here." : "Switches on once the Lightfoot domain is connected. Until then your links and QR posters use the current address."}</div>
            </div>
          </div>
        </Card>

        <div className="flex items-center justify-end gap-3">
          {msg && <span role="status" className={msg.tone === "good" ? "text-sm font-semibold text-good" : "text-sm font-semibold text-bad"}>{msg.text}</span>}
          <Button type="submit" size="lg" disabled={pending}>{pending ? "Saving…" : "Save"}</Button>
        </div>
      </form>

      <Preview mark={mark} shortName={shortName} gymName={gymName} p={p} />
    </div>
  );
}

/** What members and staff will see, drawn from the unsaved choices. */
function Preview({ mark, shortName, gymName, p }: { mark: MarkProps; shortName: string; gymName: string; p: ReturnType<typeof palette> }) {
  return (
    <Card aria-label="Preview" className="gap-4 lg:sticky lg:top-20">
      <div className="font-semibold">Preview</div>
      <div className="mx-auto w-[240px] overflow-hidden rounded-[28px] border-[6px] border-neutral-900 bg-background shadow-lg">
        <div className="flex items-center gap-2 px-3 py-2.5" style={{ background: p.vivid, color: p.onVivid }}>
          <GymMark mark={mark} size={26} className="ring-white/25" />
          <span className="truncate text-[13px] font-bold">{shortName}</span>
        </div>
        <div className="flex flex-col gap-2 p-3">
          <div className="text-[13px] font-semibold">Hi Priya</div>
          <div className="rounded-lg border bg-card p-2.5 text-[11px]">
            <div className="font-semibold">Today&apos;s plan</div>
            <div className="text-muted-foreground">Lower body, 40 min</div>
            <div className="mt-2 rounded-md py-1.5 text-center text-[11px] font-semibold text-white" style={{ background: p.brand }}>Start workout</div>
          </div>
          <div className="text-center"><PoweredBy className="text-[9px]" /></div>
        </div>
        <div className="grid grid-cols-4 border-t bg-card py-1.5 text-center text-[9px] font-semibold text-muted-foreground">
          <span style={{ color: p.brand }}>Home</span><span>Plan</span><span>Progress</span><span>Me</span>
        </div>
      </div>
      <div className="flex items-center gap-4">
        <div className="flex flex-col items-center gap-1">
          <GymMark mark={mark} size={52} />
          <span className="max-w-20 truncate text-[11px]">{shortName}</span>
        </div>
        <p className="text-xs text-muted-foreground">Home-screen icon when a member adds the app.</p>
      </div>
      <div className="flex items-center gap-2 rounded-lg p-2.5" style={{ background: p.sidebar }}>
        <GymMark mark={mark} size={28} className="ring-white/10" />
        <div className="min-w-0">
          <div className="truncate text-xs font-bold text-white">{shortName}</div>
          <div className="truncate text-[10px] text-white/60">{gymName === shortName ? "Your dashboard" : gymName}</div>
        </div>
      </div>
    </Card>
  );
}
