import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/shell/app-shell";
import { AddLeadForm } from "@/components/members/add-lead-form";
import { FollowUpList } from "@/components/members/follow-up-list";
import { requireStaff } from "@/lib/auth/context";
import { indiaDay, relativeDay, showDate, showDay } from "@/lib/members/dates";
import { STATUS_LABEL, STATUS_VARIANT, followUpLabel } from "@/lib/members/options";
import { leadCounts, leadFunnel, listDueFollowUps, listLeads, listTrainers, type LeadFilter } from "@/lib/members/queries";
import { formatPhone } from "@/lib/members/format";
import { cn } from "@/lib/utils";

export const metadata = { title: "Leads" };

const FILTERS: [LeadFilter, string][] = [["open", "Open"], ["enquiry", "Enquiries"], ["trial", "Trials"], ["closed", "Closed"]];

export default async function LeadsPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const ctx = await requireStaff("owner");
  const { show: wanted } = await searchParams;
  const show = FILTERS.find(([k]) => k === wanted)?.[0] ?? "open";
  const now = new Date();
  const [due, leads, counts, funnel, trainers] = await Promise.all([
    listDueFollowUps(ctx, now), listLeads(ctx, show), leadCounts(ctx), leadFunnel(ctx, 90, now), listTrainers(ctx),
  ]);

  return (
    <>
      <PageHeader title="Leads" sub={`${counts.enquiry} enquiries and ${counts.trial} trials open`} />
      <div className="grid gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Add a lead</CardTitle>
            <CardDescription>Name, phone and where they heard of you. Follow-ups are set for day 1, 3 and 7.</CardDescription>
          </CardHeader>
          <AddLeadForm trainers={trainers} today={indiaDay(now)} />
        </Card>

        <Card className="gap-2">
          <CardHeader>
            <CardTitle>Follow-ups due</CardTitle>
            <CardDescription>Today and overdue. WhatsApp opens on your phone with the message filled in.</CardDescription>
          </CardHeader>
          <FollowUpList rows={due} gymName={ctx.gym.name} now={now} empty="Nothing due. Nice." />
        </Card>

        <section aria-label="Lead list" className="grid gap-3">
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Show">
            {FILTERS.map(([k, label]) => (
              <Link
                key={k}
                href={k === "open" ? "/gym/leads" : `/gym/leads?show=${k}`}
                role="tab"
                aria-selected={show === k}
                className={cn("rounded-full border bg-card px-3 py-1 text-sm font-semibold text-muted-foreground", show === k && "border-primary bg-primary text-primary-foreground")}
              >
                {label} <span className="ml-1 opacity-70">{counts[k]}</span>
              </Link>
            ))}
          </div>
          <Card className="gap-0 p-0">
            <ul className="divide-y" aria-label="Leads">
              {leads.map((l) => {
                const next = l.followUps[0];
                return (
                  <li key={l.id}>
                    <Link href={`/gym/members/${l.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-muted">
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold">{l.name}</div>
                        <div className="text-xs text-muted-foreground">
                          {formatPhone(l.phone)} · {l.source ?? "Source not recorded"} · added {relativeDay(l.createdAt, now)}
                          {l.trainer && <> · {l.trainer.name}</>}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {l.status === "trial" && l.trialStartsOn && l.trialEndsOn && <>Trial {showDate(l.trialStartsOn)} to {showDate(l.trialEndsOn)}. </>}
                          {l.status === "closed" && l.closedReason && <>Closed: {l.closedReason}. </>}
                          {next && <>Next: {followUpLabel(next.kind)}, {showDay(next.dueAt)}.</>}
                        </div>
                      </div>
                      <Badge variant={STATUS_VARIANT[l.status]}>{STATUS_LABEL[l.status]}</Badge>
                    </Link>
                  </li>
                );
              })}
              {leads.length === 0 && <li className="px-4 py-6 text-sm text-muted-foreground">No leads here yet.</li>}
            </ul>
          </Card>
        </section>

        <Card>
          <CardHeader>
            <CardTitle>Where leads come from</CardTitle>
            <CardDescription>Leads added in the last 90 days, by source.</CardDescription>
          </CardHeader>
          {funnel.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-xs text-muted-foreground">
                  <tr><th className="py-1.5 pr-3 font-semibold">Source</th><th className="px-3 text-right font-semibold">Leads</th><th className="px-3 text-right font-semibold">Booked a trial</th><th className="px-3 text-right font-semibold">Joined</th><th className="px-3 text-right font-semibold">Closed</th><th className="pl-3 text-right font-semibold">Still open</th></tr>
                </thead>
                <tbody className="divide-y">
                  {funnel.map((f) => (
                    <tr key={f.source}>
                      <td className="py-2 pr-3 font-medium">{f.source}</td>
                      <td className="px-3 text-right tabular-nums">{f.leads}</td>
                      <td className="px-3 text-right tabular-nums">{f.trials}</td>
                      <td className="px-3 text-right tabular-nums">{f.joined}{f.leads ? <span className="ml-1 text-xs text-muted-foreground">({Math.round((f.joined / f.leads) * 100)}%)</span> : null}</td>
                      <td className="px-3 text-right tabular-nums">{f.closed}</td>
                      <td className="pl-3 text-right tabular-nums">{f.open}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="text-sm text-muted-foreground">No leads in the last 90 days yet.</p>}
        </Card>
      </div>
    </>
  );
}
