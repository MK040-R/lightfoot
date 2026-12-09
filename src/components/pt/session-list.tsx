import Link from "next/link";
import { MessageCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ActionButton } from "@/components/members/action-form";
import { RULES } from "@/config/rules";
import { relativeDay } from "@/lib/members/dates";
import { firstName, waLink } from "@/lib/members/whatsapp";
import type { SessionRow } from "@/lib/pt/queries";
import { showTime } from "@/lib/pt/slots";
import { cancelAction, markAction } from "@/app/gym/schedule/actions";
import { cn } from "@/lib/utils";

const STATUS = {
  booked: { label: "Booked", variant: "default" },
  attended: { label: "Done", variant: "good" },
  no_show: { label: "No-show", variant: "bad" },
  cancelled: { label: "Cancelled", variant: "outline" },
} as const;

function reminder(s: SessionRow, now: Date) {
  const when = relativeDay(s.startsAt, now);
  return `Hi ${firstName(s.member.name)}, see you ${when === "today" || when === "tomorrow" ? when : "on " + when} at ${showTime(s.startsAt)} for your PT session. ${firstName(s.trainer.name)}`;
}

/** PT sessions as a time-ordered list with Done, No-show, Cancel and a WhatsApp reminder. */
export function SessionList({ rows, now, showTrainer, empty, markNext = true }: { rows: SessionRow[]; now: Date; showTrainer?: boolean; empty: React.ReactNode; markNext?: boolean }) {
  if (!rows.length) return <p className="px-4 py-6 text-sm text-muted-foreground">{empty}</p>;
  const nextId = markNext && rows.find((r) => r.status === "booked" && r.endsAt > now)?.id;
  return (
    <ul className="divide-y" aria-label="PT sessions">
      {rows.map((s) => {
        const markable = s.status === "booked" && s.startsAt.getTime() - now.getTime() <= RULES.pt.markEarlyMins * 60_000;
        const overdue = s.status === "booked" && s.endsAt < now;
        const left = s.pkg ? s.pkg.total - s.pkg.used : null;
        return (
          <li key={s.id} className={cn("flex flex-wrap items-start gap-x-4 gap-y-2 px-4 py-3", s.id === nextId && "bg-brand-soft/40", s.status === "cancelled" && "opacity-60")}>
            <div className="w-20 shrink-0 tabular-nums">
              <div className="font-semibold">{showTime(s.startsAt)}</div>
              <div className="text-xs text-muted-foreground">to {showTime(s.endsAt)}</div>
            </div>
            <div className="min-w-40 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <Link href={`/gym/members/${s.member.id}`} className="font-semibold hover:underline">{s.member.name}</Link>
                <Badge variant={overdue ? "warn" : STATUS[s.status].variant}>{overdue ? "Mark it" : STATUS[s.status].label}</Badge>
                {s.id === nextId && !overdue && <Badge variant="outline">Next</Badge>}
              </div>
              <div className="text-xs text-muted-foreground">
                {showTrainer && <>{s.trainer.name} · </>}
                {s.pkg ? <>{s.pkg.name} · <span className={cn(left != null && left <= RULES.pt.lowSessionsLeft && "font-semibold text-warn")}>{left} of {s.pkg.total} left</span></> : "No package"}
                {s.seriesId && <> · repeats weekly</>}
                {s.bookedBy === "member" && <> · booked by member</>}
                {s.note && <> · {s.note}</>}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {markable && (
                <>
                  <ActionButton action={markAction} fields={{ bookingId: s.id, to: "attended" }} variant="secondary">Done</ActionButton>
                  <ActionButton action={markAction} fields={{ bookingId: s.id, to: "no_show" }}>No-show</ActionButton>
                </>
              )}
              {(s.status === "attended" || s.status === "no_show") && (
                <ActionButton action={markAction} fields={{ bookingId: s.id, to: "booked" }} variant="ghost">Undo</ActionButton>
              )}
              {s.status === "booked" && s.endsAt > now && (
                <a
                  href={waLink(s.member.phone, reminder(s, now))} target="_blank" rel="noreferrer"
                  className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-accent-blue hover:bg-muted"
                  aria-label={`Remind ${s.member.name} on WhatsApp`}
                >
                  <MessageCircle className="size-4" /> Remind
                </a>
              )}
              {s.status === "booked" && (
                <details className="relative">
                  <summary className="cursor-pointer list-none px-1 text-sm font-semibold text-muted-foreground">Cancel</summary>
                  <div className="absolute right-0 z-10 mt-1 grid w-56 gap-2 rounded-xl border bg-card p-3 shadow-md">
                    <p className="text-xs text-muted-foreground">No session is used when you cancel.</p>
                    <ActionButton action={cancelAction} fields={{ bookingId: s.id }}>Cancel this one</ActionButton>
                    {s.seriesId && <ActionButton action={cancelAction} fields={{ bookingId: s.id, series: "1" }} variant="ghost">This and later repeats</ActionButton>}
                  </div>
                </details>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
