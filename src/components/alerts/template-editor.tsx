"use client";
import { ActionForm } from "@/components/members/action-form";
import { saveTemplateAction } from "@/app/gym/alerts/actions";

/** One alert kind's WhatsApp text. Empty and save = back to the default. */
export function TemplateEditor({ kind, label, value, fallback }: { kind: string; label: string; value: string | null; fallback: string }) {
  return (
    <ActionForm action={saveTemplateAction} submit="Save" size="sm" variant="outline">
      <input type="hidden" name="kind" value={kind} />
      <label className="grid gap-1 text-sm">
        <span className="font-semibold">{label}</span>
        <textarea name="body" rows={3} defaultValue={value ?? fallback} maxLength={1000} className="rounded-md border bg-card px-3 py-2 text-sm" />
        <span className="text-xs text-muted-foreground">{value ? "Your text." : "Default text."} Clear the box and save to go back to the default.</span>
      </label>
    </ActionForm>
  );
}
