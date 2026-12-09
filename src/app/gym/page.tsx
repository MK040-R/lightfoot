import Link from "next/link";
import { redirect } from "next/navigation";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/shell/app-shell";
import { AlertList } from "@/components/alerts/alert-list";
import { OwnerDashboard } from "@/components/dashboard/owner-dashboard";
import { requireStaff } from "@/lib/auth/context";
import { alertCounts, listAlerts } from "@/lib/alerts/service";
import { ensureAlertsFresh } from "@/lib/alerts/sync";
import { parseRange } from "@/lib/dashboard/metrics";
import { dashboardData } from "@/lib/dashboard/queries";
import { setupProgress } from "@/lib/gym-setup/progress";
import { SetupCard } from "./setup/setup-card";

export default async function GymHome({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  const ctx = await requireStaff();
  const { actor, gym } = ctx;
  await ensureAlertsFresh(actor.gymId);
  const now = new Date();

  if (actor.role === "owner") {
    const setup = await setupProgress(ctx);
    // A brand new gym has nothing to show on a dashboard: start the owner in the setup guide.
    if (!setup.finished && setup.blank) redirect("/gym/setup");
    const range = parseRange((await searchParams).range);
    const [d, today] = await Promise.all([dashboardData(ctx, range, now), listAlerts(ctx, { view: "open", take: 5 }, now)]);
    return (
      <>
        <PageHeader eyebrow={gym.name} title="Dashboard" />
        {!setup.finished && <SetupCard steps={setup.steps} />}
        <OwnerDashboard d={d} range={range} today={today} now={now} />
      </>
    );
  }

  const [rows, counts] = await Promise.all([listAlerts(ctx, { view: "open" }, now), alertCounts(ctx, undefined, now)]);
  return (
    <>
      <PageHeader eyebrow={gym.name} title="My day" sub={`Hi ${actor.name.split(" ")[0]}. ${counts.all ? `${counts.all} of your members need a nudge today.` : "Nobody needs chasing today."}`} />
      <div className="grid gap-3">
        <Card className="gap-0 p-0">
          <AlertList rows={rows} now={now} empty="All caught up. Nice." />
        </Card>
        <p className="text-xs text-muted-foreground">
          Re-tests due, pain reports and today&apos;s sessions will join this list soon. <Link href="/gym/alerts?view=snoozed" className="underline">Snoozed</Link> ·{" "}
          <Link href="/gym/alerts?view=closed" className="underline">Closed</Link>
        </p>
      </div>
    </>
  );
}
