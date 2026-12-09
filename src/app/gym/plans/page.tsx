import Link from "next/link";
import { Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/shell/app-shell";
import { requireStaff } from "@/lib/auth/context";
import { GOALS } from "@/lib/intake/catalogue";
import { LEVELS } from "@/lib/plans/content";
import { listTemplates } from "@/lib/plans/queries";

export const metadata = { title: "Plans" };

const SHARE_LABEL = { private: "Only me", gym: "Whole gym", some: "Shared" } as const;

type Row = Awaited<ReturnType<typeof listTemplates>>[number];

function PlanRows({ rows, empty }: { rows: Row[]; empty: string }) {
  if (!rows.length) return <p className="px-4 py-4 text-sm text-muted-foreground">{empty}</p>;
  return (
    <ul className="divide-y">
      {rows.map((r) => (
        <li key={r.id}>
          <Link href={`/gym/plans/${r.id}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 hover:bg-muted">
            <div className="min-w-48 flex-1">
              <div className="font-semibold">{r.name}</div>
              <div className="text-xs text-muted-foreground">
                {r.days} day{r.days === 1 ? "" : "s"} · {r.exercises} exercises · {LEVELS.find((l) => l.key === r.level)?.label}
                {r.goal && <> · {GOALS.find((g) => g.key === r.goal)?.label}</>}
                {!r.mine && <> · by {r.author}</>}
              </div>
            </div>
            <span className="text-sm text-muted-foreground">{r.members} member{r.members === 1 ? "" : "s"} on it</span>
            <Badge variant={r.sharing === "private" ? "outline" : "default"}>{r.sharing === "some" ? `Shared with ${r.sharedCount}` : SHARE_LABEL[r.sharing as keyof typeof SHARE_LABEL]}</Badge>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default async function PlansPage({ searchParams }: { searchParams: Promise<{ archived?: string }> }) {
  const ctx = await requireStaff();
  const archived = (await searchParams).archived === "1";
  const rows = await listTemplates(ctx, archived);
  const mine = rows.filter((r) => r.mine);
  const others = rows.filter((r) => !r.mine);
  const owner = ctx.actor.role === "owner";
  return (
    <>
      <PageHeader
        title={archived ? "Archived plans" : "Plans"}
        sub="Build a workout plan once, give it to one member or many, and share it with other trainers."
        actions={!archived && <Button asChild><Link href="/gym/plans/new"><Plus /> New plan</Link></Button>}
      />
      <div className="grid gap-4">
        <Card className="gap-0 p-0">
          <CardHeader className="p-4 pb-1"><CardTitle>{archived ? "Archived" : "My plans"}</CardTitle></CardHeader>
          <PlanRows rows={archived ? rows : mine} empty={archived ? "Nothing archived." : "No plans yet. Start one with New plan: pick days, add exercises from the library or your gym's machines, and set sets and reps."} />
        </Card>
        {!archived && (
          <Card className="gap-0 p-0">
            <CardHeader className="p-4 pb-1">
              <CardTitle>{owner ? "Trainers' plans" : "Shared with me"}</CardTitle>
              <CardDescription>{owner ? "Every plan in the gym." : "Give these to your members as they are, or make a copy and change it."}</CardDescription>
            </CardHeader>
            <PlanRows rows={others} empty="Nothing shared yet." />
          </Card>
        )}
        <p className="text-xs text-muted-foreground">
          {archived ? <Link href="/gym/plans" className="underline">Back to plans</Link> : <Link href="/gym/plans?archived=1" className="underline">Archived plans</Link>}
        </p>
      </div>
    </>
  );
}
