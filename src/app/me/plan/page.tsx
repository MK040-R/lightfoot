import Link from "next/link";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/shell/app-shell";
import { LogWorkout } from "@/components/plans/log-workout";
import { requireMember } from "@/lib/auth/context";
import { dateOnly, indiaDay, showDate } from "@/lib/members/dates";
import { cuesFor } from "@/lib/plans/content";
import { currentPlan } from "@/lib/plans/service";
import { cn } from "@/lib/utils";

export const metadata = { title: "Plan" };

type Done = { day?: number; dayName?: string; items?: { i: number }[] };

export default async function PlanPage({ searchParams }: { searchParams: Promise<{ day?: string }> }) {
  const ctx = await requireMember();
  const cur = await currentPlan(ctx.db, ctx.actor.memberId);
  if (!cur || !cur.plan.days.length) {
    return (
      <>
        <PageHeader title="Plan" />
        <Card>
          <CardHeader>
            <CardTitle>No plan yet</CardTitle>
            <CardDescription>Your trainer builds your plan after your movement test. It shows here with every exercise, sets and reps.</CardDescription>
          </CardHeader>
        </Card>
      </>
    );
  }
  const logs = await ctx.db.sessionLog.findMany({
    where: { memberId: ctx.actor.memberId, planVersionId: cur.id },
    select: { date: true, exercisesDone: true, location: true },
    orderBy: { date: "desc" },
    take: 30,
  });
  const today = indiaDay(new Date());
  // Suggest the day after the last one logged, so members rotate through the plan.
  const last = logs[0]?.exercisesDone as Done | undefined;
  const lastDay = typeof last?.day === "number" ? last.day : -1;
  const loggedToday = logs.filter((l) => l.date.toISOString().slice(0, 10) === today);
  const suggested = loggedToday.length ? ((loggedToday[0]!.exercisesDone as Done).day ?? 0) : (lastDay + 1) % cur.plan.days.length;
  const want = Number((await searchParams).day);
  const dayIndex = Number.isInteger(want) && want >= 0 && want < cur.plan.days.length ? want : suggested;
  const day = cur.plan.days[dayIndex]!;
  const doneToday = (loggedToday.find((l) => (l.exercisesDone as Done).day === dayIndex)?.exercisesDone as Done | undefined)?.items?.map((x) => x.i) ?? [];
  const thisWeek = logs.filter((l) => dateOnly(today).getTime() - l.date.getTime() < 7 * 86_400_000).length; // last 7 days

  return (
    <>
      <PageHeader title={cur.name} sub={`${cur.plan.days.length} day${cur.plan.days.length === 1 ? "" : "s"} · ${thisWeek} workout${thisWeek === 1 ? "" : "s"} logged in the last 7 days`} />
      <div className="grid gap-4">
        {cur.notes && <Card><p className="text-sm">{cur.notes}</p></Card>}
        <nav className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1" aria-label="Plan days">
          {cur.plan.days.map((d, i) => (
            <Link key={i} href={`/me/plan?day=${i}`} scroll={false} className={cn("shrink-0 rounded-full border px-3 py-1.5 text-sm font-semibold", i === dayIndex ? "border-brand bg-brand text-white" : "text-muted-foreground")}>
              {d.name}{i === suggested && !loggedToday.length ? " · next" : ""}
            </Link>
          ))}
        </nav>
        <Card>
          <CardHeader>
            <CardTitle>{day.name}</CardTitle>
            <CardDescription>Tap each exercise as you finish it, then save.</CardDescription>
          </CardHeader>
          <LogWorkout key={`${cur.id}-${dayIndex}`} dayIndex={dayIndex} day={day} cues={day.items.map((it) => cuesFor(it.ref))} doneToday={doneToday} />
        </Card>
        {logs.length > 0 && (
          <Card className="gap-2">
            <CardTitle>Recent workouts</CardTitle>
            <ul className="grid gap-1 text-sm">
              {logs.slice(0, 7).map((l, i) => {
                const d = l.exercisesDone as Done;
                return <li key={i}>{showDate(l.date)} · {d.dayName ?? "Workout"} · {d.items?.length ?? 0} exercises{l.location === "home" ? " · at home" : ""}</li>;
              })}
            </ul>
          </Card>
        )}
      </div>
    </>
  );
}
