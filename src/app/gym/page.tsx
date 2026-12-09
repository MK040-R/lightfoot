import { redirect } from "next/navigation";
import { PageHeader } from "@/components/shell/app-shell";
import { MyDay } from "@/components/pt/my-day";
import { OwnerDashboard } from "@/components/dashboard/owner-dashboard";
import { requireStaff } from "@/lib/auth/context";
import { alertCounts, listAlerts } from "@/lib/alerts/service";
import { ensureAlertsFresh } from "@/lib/alerts/sync";
import { parseRange } from "@/lib/dashboard/metrics";
import { dashboardData } from "@/lib/dashboard/queries";
import { setupProgress } from "@/lib/gym-setup/progress";
import { SetupCard } from "./setup/setup-card";
import { addDays, indiaDay } from "@/lib/members/dates";
import { needsBooking, ptRoster, runningLow, sessionsBetween } from "@/lib/pt/queries";
import { showTime, weekStart } from "@/lib/pt/slots";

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

  const today = indiaDay(now);
  const monday = weekStart(today);
  const [todays, tomorrow, week, roster, alerts, counts] = await Promise.all([
    sessionsBetween(ctx, today, addDays(today, 1), { cancelled: true }),
    sessionsBetween(ctx, addDays(today, 1), addDays(today, 2)),
    sessionsBetween(ctx, monday, addDays(monday, 7)),
    ptRoster(ctx, now),
    listAlerts(ctx, { view: "open" }, now),
    alertCounts(ctx, undefined, now),
  ]);
  const live = todays.filter((s) => s.status !== "cancelled");
  const next = live.find((s) => s.status === "booked" && s.endsAt > now);
  const parts = [
    live.length ? `${live.length} PT session${live.length === 1 ? "" : "s"} today${next ? `, next at ${showTime(next.startsAt)}` : ""}.` : "No PT sessions today.",
    counts.all ? `${counts.all} member${counts.all === 1 ? "" : "s"} need${counts.all === 1 ? "s" : ""} a nudge.` : "",
  ];
  return (
    <>
      <PageHeader eyebrow={gym.name} title="My day" sub={`Hi ${actor.name.split(" ")[0]}. ${parts.filter(Boolean).join(" ")}`} />
      <MyDay
        now={now}
        d={{
          today: todays, tomorrow, weekCount: week.length, toBook: needsBooking(roster, now), low: runningLow(roster, today),
          alerts, trainerName: actor.name, gymName: gym.name,
        }}
      />
    </>
  );
}
