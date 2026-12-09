import Link from "next/link";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/shell/app-shell";
import { AlertList } from "@/components/alerts/alert-list";
import { requireStaff } from "@/lib/auth/context";
import { ALERT_TABS, type AlertTab } from "@/lib/alerts/kinds";
import { alertCounts, listAlerts, type AlertView } from "@/lib/alerts/service";
import { ensureAlertsFresh } from "@/lib/alerts/sync";
import { listTrainers } from "@/lib/members/queries";
import { cn } from "@/lib/utils";

export const metadata = { title: "Alerts" };

const VIEWS: [AlertView, string][] = [["open", "To do"], ["snoozed", "Snoozed"], ["closed", "Closed (14 days)"]];

function href(p: { tab?: string; view?: string; trainer?: string }) {
  const q = new URLSearchParams(Object.entries(p).filter(([, v]) => v && v !== "all" && v !== "open") as [string, string][]);
  const s = q.toString();
  return s ? `/gym/alerts?${s}` : "/gym/alerts";
}

export default async function AlertsPage({ searchParams }: { searchParams: Promise<{ tab?: string; view?: string; trainer?: string }> }) {
  const ctx = await requireStaff();
  const sp = await searchParams;
  const tab = (ALERT_TABS.find((t) => t.key === sp.tab)?.key ?? "all") as AlertTab;
  const view = (VIEWS.find(([v]) => v === sp.view)?.[0] ?? "open") as AlertView;
  const owner = ctx.actor.role === "owner";
  const trainer = owner ? sp.trainer : undefined;
  await ensureAlertsFresh(ctx.actor.gymId);
  const now = new Date();
  const [rows, counts, trainers] = await Promise.all([
    listAlerts(ctx, { tab, view, trainer }, now),
    alertCounts(ctx, trainer, now),
    owner ? listTrainers(ctx) : Promise.resolve([]),
  ]);

  return (
    <>
      <PageHeader
        title="Alerts"
        sub={owner ? "Everyone who needs a nudge today: payments, renewals, members drifting away, trials and follow-ups." : "Your members who need a nudge today."}
      />
      <div className="grid gap-3">
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Alert type">
          {ALERT_TABS.map((t) => (
            <Link
              key={t.key}
              href={href({ tab: t.key, view, trainer })}
              role="tab"
              aria-selected={tab === t.key}
              className={cn("rounded-full border bg-card px-3 py-1 text-sm font-semibold text-muted-foreground", tab === t.key && "border-primary bg-primary text-primary-foreground")}
            >
              {t.label} <span className="ml-1 opacity-70">{counts[t.key]}</span>
            </Link>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-3 text-sm">
          {VIEWS.map(([v, label]) => (
            <Link key={v} href={href({ tab, view: v, trainer })} aria-current={view === v ? "page" : undefined} className={cn("text-muted-foreground hover:underline", view === v && "font-semibold text-foreground underline")}>
              {label}
            </Link>
          ))}
          {owner && trainers.length > 0 && (
            <form className="ml-auto flex items-center gap-2" action="/gym/alerts">
              <input type="hidden" name="tab" value={tab} />
              <input type="hidden" name="view" value={view} />
              <label htmlFor="trainer" className="text-muted-foreground">Trainer</label>
              <select id="trainer" name="trainer" defaultValue={trainer ?? ""} className="rounded-md border bg-card px-2 py-1">
                <option value="">Everyone</option>
                {trainers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                <option value="none">No trainer</option>
              </select>
              <button className="rounded-md border px-2 py-1 font-semibold">Show</button>
            </form>
          )}
        </div>
        <Card className="gap-0 p-0">
          <AlertList rows={rows} now={now} showTrainer={owner} empty={view === "open" ? "Nothing to chase right now. Nice." : "Nothing here."} />
        </Card>
        <p className="text-xs text-muted-foreground">
          WhatsApp opens on your phone with the message filled in; you can edit it before sending. Each tap is logged in Messages.
          Alerts close on their own when the reason goes away (a visit, a renewal, a payment).
        </p>
      </div>
    </>
  );
}
