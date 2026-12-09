import Link from "next/link";
import { MessageCircle, Phone } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ActionButton } from "@/components/members/action-form";
import { alertDismissAction, alertDoneAction, alertReopenAction, alertSnoozeAction } from "@/app/gym/alerts/actions";
import { RULES } from "@/config/rules";
import { describeAlert } from "@/lib/alerts/describe";
import { KIND_LABEL, KIND_VARIANT, isAlertKind } from "@/lib/alerts/kinds";
import { relativeDay, showDay } from "@/lib/members/dates";

export type AlertListRow = {
  id: string;
  kind: string;
  status: string;
  dueOn: Date;
  data: unknown;
  snoozedUntil: Date | null;
  contactedAt: Date | null;
  resolvedAt: Date | null;
  member: { id: string; name: string; phone: string; trainer: { id: string; name: string } | null };
};

const CLOSED_LABEL: Record<string, string> = { done: "Done", dismissed: "Dismissed", cleared: "Resolved itself" };

/**
 * Alerts with one-tap WhatsApp (logged, then opens WhatsApp with the text filled in), call,
 * done, snooze and dismiss. `compact` drops snooze and dismiss, for the dashboard.
 */
export function AlertList({ rows, now, showTrainer, compact, empty }: {
  rows: AlertListRow[];
  now: Date;
  showTrainer?: boolean;
  compact?: boolean;
  empty: string;
}) {
  if (!rows.length) return <p className="px-4 py-3 text-sm text-muted-foreground">{empty}</p>;
  return (
    <ul className="divide-y" aria-label="Alerts">
      {rows.map((a) => {
        const kind = isAlertKind(a.kind) ? a.kind : "follow_up_due";
        const open = a.status === "open" || (a.status === "snoozed" && a.snoozedUntil !== null && a.snoozedUntil <= now);
        const snoozed = a.status === "snoozed" && !open;
        return (
          <li key={a.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
            <div className="min-w-48 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <Link href={`/gym/members/${a.member.id}`} className="font-semibold hover:underline">{a.member.name}</Link>
                <Badge variant={KIND_VARIANT[kind]}>{KIND_LABEL[kind]}</Badge>
              </div>
              <div className="text-xs text-muted-foreground">
                {describeAlert(a, now)}
                {showTrainer && <> · {a.member.trainer?.name ?? "No trainer"}</>}
                {a.contactedAt && <> · WhatsApp sent {relativeDay(a.contactedAt, now)}</>}
                {snoozed && a.snoozedUntil && <> · Snoozed till {showDay(a.snoozedUntil)}</>}
                {!open && !snoozed && a.resolvedAt && <> · {CLOSED_LABEL[a.status] ?? a.status} {relativeDay(a.resolvedAt, now)}</>}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {(open || snoozed) && (
                <>
                  <Button asChild variant="outline" size="sm">
                    <a href={`/gym/alerts/${a.id}/whatsapp`} target="_blank" rel="noreferrer" aria-label={`WhatsApp ${a.member.name}`}>
                      <MessageCircle /> WhatsApp
                    </a>
                  </Button>
                  <Button asChild variant="ghost" size="sm">
                    <a href={`tel:${a.member.phone}`} aria-label={`Call ${a.member.name}`}><Phone /></a>
                  </Button>
                  <ActionButton action={alertDoneAction} fields={{ alertId: a.id }} variant="secondary">Done</ActionButton>
                  {!compact && (
                    <details className="relative">
                      <summary className="cursor-pointer list-none rounded-md px-2 py-1 text-sm font-semibold text-muted-foreground hover:bg-muted">More</summary>
                      <div className="absolute right-0 z-10 mt-1 flex w-max flex-col gap-1 rounded-md border bg-card p-2 shadow-md">
                        <span className="px-1 text-xs text-muted-foreground">Snooze for</span>
                        <div className="flex gap-1">
                          {RULES.alerts.snoozeDays.map((d) => (
                            <ActionButton key={d} action={alertSnoozeAction} fields={{ alertId: a.id, days: String(d) }} variant="ghost">
                              {d === 1 ? "1 day" : `${d} days`}
                            </ActionButton>
                          ))}
                        </div>
                        <ActionButton action={alertDismissAction} fields={{ alertId: a.id }} variant="ghost">Dismiss, not needed</ActionButton>
                      </div>
                    </details>
                  )}
                </>
              )}
              {(a.status === "done" || a.status === "dismissed") && (
                <ActionButton action={alertReopenAction} fields={{ alertId: a.id }} variant="ghost">Reopen</ActionButton>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
