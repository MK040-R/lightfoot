import Link from "next/link";
import { MessageCircle, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { completeFollowUpAction } from "@/app/gym/members/actions";
import { relativeDay } from "@/lib/members/dates";
import { followUpLabel } from "@/lib/members/options";
import { followUpText, waLink } from "@/lib/members/whatsapp";
import { cn } from "@/lib/utils";
import { ActionButton } from "./action-form";

export type FollowUpRow = {
  id: string;
  kind: string;
  note: string | null;
  dueAt: Date;
  member?: { id: string; name: string; phone: string };
};

/**
 * Follow-ups with one-tap WhatsApp and call, and Done. Until the gym's WhatsApp number is
 * connected, WhatsApp opens on the trainer's own phone with the message filled in.
 */
export function FollowUpList({ rows, gymName, now, member, empty }: {
  rows: FollowUpRow[];
  gymName: string;
  now: Date;
  member?: { id: string; name: string; phone: string };
  empty: string;
}) {
  if (!rows.length) return <p className="text-sm text-muted-foreground">{empty}</p>;
  return (
    <ul className="divide-y" aria-label="Follow-ups">
      {rows.map((f) => {
        const who = f.member ?? member!;
        const overdue = f.dueAt < now && relativeDay(f.dueAt, now) !== "today";
        return (
          <li key={f.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5">
            <div className="min-w-40 flex-1">
              {f.member ? (
                <Link href={`/gym/members/${who.id}`} className="font-semibold hover:underline">{who.name}</Link>
              ) : (
                <span className="font-semibold">{followUpLabel(f.kind)}</span>
              )}
              <div className="text-xs text-muted-foreground">
                {f.member && <>{followUpLabel(f.kind)} · </>}
                <span className={cn(overdue && "font-semibold text-bad")}>Due {relativeDay(f.dueAt, now)}</span>
                {f.note && <> · {f.note}</>}
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <Button asChild variant="outline" size="sm">
                <a href={waLink(who.phone, followUpText(f.kind, who, gymName))} target="_blank" rel="noreferrer" aria-label={`WhatsApp ${who.name}`}>
                  <MessageCircle /> WhatsApp
                </a>
              </Button>
              <Button asChild variant="ghost" size="sm">
                <a href={`tel:${who.phone}`} aria-label={`Call ${who.name}`}><Phone /></a>
              </Button>
              <ActionButton action={completeFollowUpAction} fields={{ followUpId: f.id }} variant="secondary">Done</ActionButton>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
