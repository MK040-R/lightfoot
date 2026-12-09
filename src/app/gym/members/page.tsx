import Link from "next/link";
import { Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/shell/app-shell";
import { AddLeadForm } from "@/components/members/add-lead-form";
import { BulkAssignForm } from "@/components/members/bulk-assign";
import { Select } from "@/components/members/fields";
import { FollowUpList } from "@/components/members/follow-up-list";
import { requireStaff } from "@/lib/auth/context";
import { indiaDay, showDate, showDay } from "@/lib/members/dates";
import { formatPhone } from "@/lib/members/format";
import { STATUS_LABEL, STATUS_VARIANT } from "@/lib/members/options";
import { MEMBER_FILTERS, listDueFollowUps, listMembersFiltered, listTrainers, memberCounts, type MemberFilter, type MemberQuery } from "@/lib/members/queries";
import { cn } from "@/lib/utils";

export const metadata = { title: "Members" };

const CHIP_LABEL: Record<MemberFilter, string> = {
  all: "All", enquiry: "Enquiries", trial: "Trials", active: "Members", at_risk: "At risk", paused: "Paused", lapsed: "Lapsed", gone: "Gone",
};

type Search = { q?: string; status?: string; trainer?: string };

function href(base: Search, patch: Search) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...base, ...patch })) if (v && !(k === "status" && v === "all")) p.set(k, v);
  const s = p.toString();
  return s ? `/gym/members?${s}` : "/gym/members";
}

export default async function MembersPage({ searchParams }: { searchParams: Promise<Search> }) {
  const ctx = await requireStaff();
  const owner = ctx.actor.role === "owner";
  const sp = await searchParams;
  const query: MemberQuery = {
    q: sp.q?.slice(0, 60),
    status: (MEMBER_FILTERS as readonly string[]).includes(sp.status ?? "") ? (sp.status as MemberFilter) : "all",
    trainer: owner ? sp.trainer : undefined,
  };
  const now = new Date();
  const [members, counts, trainers, due] = await Promise.all([
    listMembersFiltered(ctx, query),
    memberCounts(ctx, query),
    owner ? listTrainers(ctx) : Promise.resolve([]),
    owner ? Promise.resolve([]) : listDueFollowUps(ctx, now),
  ]);
  const base: Search = { q: query.q, status: query.status, trainer: query.trainer };
  const chips = MEMBER_FILTERS.filter((k) => k === "all" || k === query.status || counts[k]);

  const list = (
    <Card className="gap-0 p-0">
      <ul className="divide-y" aria-label="Members">
        {members.map((m) => (
          <li key={m.id} className="flex items-center gap-3 px-4 py-3">
            {owner && <input type="checkbox" name="memberId" value={m.id} aria-label={`Select ${m.name}`} className="size-4 accent-primary" />}
            <Link href={`/gym/members/${m.id}`} className="min-w-0 flex-1 hover:underline-offset-4">
              <div className="font-semibold hover:underline">{m.name}</div>
              <div className="text-xs text-muted-foreground">
                {formatPhone(m.phone)}
                {owner && <> · {m.trainer ? m.trainer.name : <span className="font-semibold text-warn">No trainer</span>}</>}
                {m.track && <> · {m.track === "pt" ? "PT" : "Plan"} track</>}
                {m.status === "trial" && m.trialEndsOn && <> · trial ends {showDate(m.trialEndsOn)}</>}
                {m.followUps[0] && <> · follow-up {showDay(m.followUps[0].dueAt)}</>}
              </div>
            </Link>
            <Badge variant={STATUS_VARIANT[m.status]}>{STATUS_LABEL[m.status]}</Badge>
          </li>
        ))}
        {members.length === 0 && <li className="px-4 py-6 text-sm text-muted-foreground">{query.q ? "Nobody matches that search." : "No members here yet."}</li>}
      </ul>
    </Card>
  );

  return (
    <>
      <PageHeader
        title={owner ? "Members" : "My members"}
        sub={`${counts.all ?? 0} ${owner ? "in your gym" : "assigned to you"}${owner ? ". Enquiries and closed leads are under Leads." : ""}`}
        actions={<>
          <Button asChild variant="outline"><Link href="/gym/members/check-ins">Check-ins</Link></Button>
          {owner && <Button asChild variant="outline"><Link href="/gym/leads">Add a lead</Link></Button>}
        </>}
      />
      <div className="grid gap-4">
        {!owner && (
          <>
            <Card className="gap-2">
              <CardHeader>
                <CardTitle>Follow-ups due</CardTitle>
                <CardDescription>Today and overdue, for your members and leads.</CardDescription>
              </CardHeader>
              <FollowUpList rows={due} gymName={ctx.gym.name} now={now} empty="Nothing due today." />
            </Card>
            <details className="group rounded-2xl border bg-card p-4 shadow-xs">
              <summary className="cursor-pointer text-[17px] font-semibold">Add a lead</summary>
              <p className="mt-1 mb-3 text-sm text-muted-foreground">They&apos;re assigned to you. Follow-ups are set for day 1, 3 and 7.</p>
              <AddLeadForm today={indiaDay(now)} />
            </details>
          </>
        )}

        <form role="search" action="/gym/members" className="flex flex-wrap gap-2">
          {query.status !== "all" && <input type="hidden" name="status" value={query.status} />}
          <div className="relative min-w-52 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input name="q" defaultValue={query.q} placeholder="Name or phone" aria-label="Search members" className="pl-9" />
          </div>
          {owner && (
            <Select name="trainer" defaultValue={query.trainer ?? ""} aria-label="Trainer" className="w-auto">
              <option value="">All trainers</option>
              {trainers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              <option value="none">No trainer</option>
            </Select>
          )}
          <Button type="submit" variant="outline">Search</Button>
        </form>

        <div className="flex flex-wrap gap-2" aria-label="Filter by status">
          {chips.map((k) => (
            <Link
              key={k}
              href={href(base, { status: k })}
              aria-current={query.status === k ? "true" : undefined}
              className={cn("rounded-full border bg-card px-3 py-1 text-sm font-semibold text-muted-foreground", query.status === k && "border-primary bg-primary text-primary-foreground")}
            >
              {CHIP_LABEL[k]} <span className="ml-1 opacity-70">{counts[k] ?? 0}</span>
            </Link>
          ))}
        </div>

        {owner && trainers.length > 0 && members.length > 0 ? <BulkAssignForm trainers={trainers}>{list}</BulkAssignForm> : list}
      </div>
    </>
  );
}
