import Link from "next/link";
import { Card } from "@/components/ui/card";
import { AlertList, type AlertListRow } from "@/components/alerts/alert-list";
import { rupees } from "@/lib/alerts/templates";
import { RANGES, type RangeDays } from "@/lib/dashboard/metrics";
import type { DashboardData } from "@/lib/dashboard/queries";
import { STATUS_LABEL } from "@/lib/members/options";
import { cn } from "@/lib/utils";
import { AttendanceChart, BarList, StatTile, Widget } from "./widgets";

const STATUS_LINK: Record<string, string> = {
  enquiry: "/gym/leads?show=enquiry",
  trial: "/gym/leads?show=trial",
  closed: "/gym/leads?show=closed",
};

export function OwnerDashboard({ d, range, today, now }: { d: DashboardData; range: RangeDays; today: AlertListRow[]; now: Date }) {
  const avg = d.days ? Math.round((d.visits.now / d.days) * 10) / 10 : 0;
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Period">
        {RANGES.map((r) => (
          <Link
            key={r}
            href={r === 30 ? "/gym" : `/gym?range=${r}`}
            role="tab"
            aria-selected={range === r}
            className={cn("rounded-full border bg-card px-3 py-1 text-sm font-semibold text-muted-foreground", range === r && "border-primary bg-primary text-primary-foreground")}
          >
            Last {r} days
          </Link>
        ))}
        <span className="text-xs text-muted-foreground">compared with the {range} days before</span>
      </div>

      <section aria-label="Headline numbers" className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatTile label="Paying members" value={d.paying} sub={`${d.members.find((m) => m.status === "trial")?.n ?? 0} on trial`} href="/gym/members" />
        <StatTile label="New leads" value={d.leads.now} delta={d.leads} href="/gym/leads" />
        <StatTile label="Joined" value={d.conversions.now} delta={d.conversions} sub={d.leads.now ? `from ${d.leads.now} new leads` : undefined} />
        <StatTile label="At risk now" value={d.atRisk} tone={d.atRisk ? "warn" : undefined} href="/gym/alerts?tab=risk" />
        <StatTile
          label="Renewals"
          value={d.renewalsDue + d.renewalsOverdue}
          sub={`${d.renewalsDue} due in ${d.renewalWindowDays} days, ${d.renewalsOverdue} overdue`}
          tone={d.renewalsOverdue ? "bad" : undefined}
          href="/gym/alerts?tab=renewals"
        />
        <StatTile label="Dues pending" value={rupees(d.dues.paise)} sub={`${d.dues.count} member${d.dues.count === 1 ? "" : "s"}`} tone={d.dues.count ? "bad" : undefined} href="/gym/alerts?tab=dues" />
      </section>

      <div className="grid gap-4 lg:grid-cols-[3fr_2fr]">
        <Widget
          title="Actions for today"
          sub={`${d.openAlerts} open alert${d.openAlerts === 1 ? "" : "s"}. Most urgent first: money, then people drifting away.`}
          action={<Link href="/gym/alerts" className="text-sm font-semibold whitespace-nowrap text-brand hover:underline">See all</Link>}
        >
          <div className="-mx-4 -mb-4 border-t sm:-mx-6"><AlertList rows={today} now={now} showTrainer compact empty="Nothing to chase today." /></div>
        </Widget>

        <Widget title="Members by status" sub="Everyone on your books right now.">
          <BarList rows={d.members.filter((m) => m.n > 0 || ["trial", "active", "at_risk"].includes(m.status)).map((m) => ({
            label: STATUS_LABEL[m.status] ?? m.status, n: m.n, href: STATUS_LINK[m.status] ?? `/gym/members?status=${m.status}`,
          }))} />
        </Widget>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Widget
          title="Attendance"
          sub={`${d.visits.now} visits, ${avg} a day, by ${d.uniqueVisitors} members${d.visits.change !== null ? ` (${d.visits.change >= 0 ? "+" : ""}${d.visits.change}% vs ${d.visits.before})` : ""}.`}
        >
          <AttendanceChart data={d.attendance} />
        </Widget>

        <Widget title="Trainer load" sub="Assigned members, trials, at risk and open alerts per trainer.">
          {d.trainerLoad.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-xs text-muted-foreground">
                  <tr><th className="py-1 font-semibold">Trainer</th><th className="py-1 text-right font-semibold">Members</th><th className="py-1 text-right font-semibold">Trials</th><th className="py-1 text-right font-semibold">At risk</th><th className="py-1 text-right font-semibold">Alerts</th></tr>
                </thead>
                <tbody className="divide-y">
                  {d.trainerLoad.map((t) => (
                    <tr key={t.id ?? "none"}>
                      <td className="py-2">{t.id ? <Link href={`/gym/alerts?trainer=${t.id}`} className="font-semibold hover:underline">{t.name}</Link> : <span className="font-semibold text-muted-foreground">{t.name}</span>}</td>
                      <td className="py-2 text-right tabular-nums">{t.members}</td>
                      <td className="py-2 text-right tabular-nums">{t.trials}</td>
                      <td className={cn("py-2 text-right tabular-nums", t.atRisk > 0 && "font-semibold text-warn")}>{t.atRisk}</td>
                      <td className="py-2 text-right tabular-nums">{t.openAlerts}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Add trainers in Trainers to see their load here.</p>
          )}
        </Widget>
      </div>
      <Card className="p-4 text-xs text-muted-foreground">
        At risk means no visit in 7 days, or a membership ending within 7 days without renewal. The rules run every night and whenever you open this page.
      </Card>
    </div>
  );
}
