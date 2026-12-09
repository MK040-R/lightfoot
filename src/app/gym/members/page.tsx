import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/shell/app-shell";
import { AddLeadForm } from "@/components/members/add-lead-form";
import { FollowUpList } from "@/components/members/follow-up-list";
import { MembersTable } from "@/components/members/members-table";
import { can } from "@/lib/access";
import { requireStaff } from "@/lib/auth/context";
import { indiaDay } from "@/lib/members/dates";
import { MEMBER_FILTERS, listDueFollowUps, listMemberTable, listTrainers } from "@/lib/members/queries";

export const metadata = { title: "Members" };

type Search = { q?: string; status?: string; trainer?: string };

export default async function MembersPage({ searchParams }: { searchParams: Promise<Search> }) {
  const ctx = await requireStaff();
  const owner = ctx.actor.role === "owner";
  const sp = await searchParams;
  const now = new Date();
  const [{ rows, today }, trainers, due] = await Promise.all([
    listMemberTable(ctx, now),
    owner ? listTrainers(ctx) : Promise.resolve([]),
    owner ? Promise.resolve([]) : listDueFollowUps(ctx, now),
  ]);
  const initial = {
    q: sp.q?.slice(0, 60),
    status: (MEMBER_FILTERS as readonly string[]).includes(sp.status ?? "") ? sp.status : "all",
    trainer: owner ? sp.trainer : undefined,
  };

  return (
    <>
      <PageHeader
        title={owner ? "Members" : "My members"}
        sub={`${rows.length} ${owner ? "in your gym" : "assigned to you"}${owner ? ". Enquiries and closed leads are under Leads." : ""}`}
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

        <MembersTable
          rows={rows} today={today} owner={owner} showMoney={can(ctx.actor, "sales.view")}
          trainers={trainers} gymName={ctx.gym.name} initial={initial}
        />
      </div>
    </>
  );
}
