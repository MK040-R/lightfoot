import { ActionButton, ActionForm } from "@/components/members/action-form";
import { addNoteAction, deleteNoteAction } from "@/app/gym/members/profile-actions";
import { relativeDay } from "@/lib/members/dates";

type Note = { id: string; body: string; createdAt: Date; authorId: string | null; authorName: string | null };

/** Staff notes on a member: newest first. Members never see these. */
export function Notes({ memberId, notes, me, owner, now }: { memberId: string; notes: Note[]; me: string; owner: boolean; now: Date }) {
  return (
    <div className="flex flex-col gap-3">
      <ActionForm action={addNoteAction} submit="Add note" variant="outline" size="sm" resetOnOk hideOk>
        <input type="hidden" name="memberId" value={memberId} />
        <label htmlFor="note-body" className="sr-only">Note</label>
        <textarea
          id="note-body" name="body" required maxLength={1000} rows={2}
          placeholder="e.g. Knee feels better. Prefers evening slots."
          className="w-full rounded-lg border border-input bg-card px-3 py-2 text-base outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/40 md:text-sm"
        />
      </ActionForm>
      <ul className="grid gap-2" aria-label="Notes">
        {notes.map((n) => (
          <li key={n.id} className="rounded-xl bg-muted/60 px-3 py-2 text-sm">
            <p className="whitespace-pre-line">{n.body}</p>
            <div className="mt-1 flex items-center justify-between gap-2 text-xs text-muted-foreground">
              <span>{n.authorName ?? "Staff"} · {relativeDay(n.createdAt, now)}</span>
              {(owner || n.authorId === me) && <ActionButton action={deleteNoteAction} fields={{ noteId: n.id }} variant="ghost">Delete</ActionButton>}
            </div>
          </li>
        ))}
        {notes.length === 0 && <li className="text-sm text-muted-foreground">No notes yet. Only staff see notes.</li>}
      </ul>
    </div>
  );
}
