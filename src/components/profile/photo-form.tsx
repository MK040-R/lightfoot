"use client";
import { useActionState, useRef, useTransition } from "react";
import { Camera, Trash2 } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { FormState } from "@/app/gym/members/actions";

type Action = (prev: FormState, form: FormData) => Promise<FormState>;

/** Shrink a photo to at most `max` px on its long side, as JPEG, before it leaves the phone. */
async function shrink(file: File, max = 512): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("encode failed"))), "image/jpeg", 0.85));
}

/** Take or pick a photo (opens the camera on phones), or remove the current one. */
export function PhotoForm({ action, memberId, hasPhoto }: { action: Action; memberId?: string; hasPhoto: boolean }) {
  const [state, formAction] = useActionState(action, {});
  const [pending, start] = useTransition();
  const input = useRef<HTMLInputElement>(null);

  async function send(file: File | null) {
    const fd = new FormData();
    if (memberId) fd.set("memberId", memberId);
    if (file) {
      try {
        fd.set("photo", new File([await shrink(file)], "photo.jpg", { type: "image/jpeg" }));
      } catch {
        fd.set("photo", file); // browser couldn't decode it (e.g. HEIC on desktop); let the server check it
      }
    } else fd.set("remove", "1");
    start(() => formAction(fd));
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        <input ref={input} type="file" accept="image/*" capture="user" className="sr-only" aria-label="Photo"
          onChange={(e) => { const f = e.target.files?.[0]; if (f) void send(f); e.target.value = ""; }} />
        <Button type="button" variant="outline" size="sm" disabled={pending} onClick={() => input.current?.click()}>
          <Camera /> {pending ? "Saving…" : hasPhoto ? "Change photo" : "Add photo"}
        </Button>
        {hasPhoto && (
          <Button type="button" variant="ghost" size="sm" disabled={pending} onClick={() => void send(null)}>
            <Trash2 /> Remove
          </Button>
        )}
      </div>
      {state.error && <Alert variant="bad">{state.error}</Alert>}
    </div>
  );
}
