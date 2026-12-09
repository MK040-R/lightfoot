import type { AttendanceStats } from "@/lib/attendance/stats";
import { showDate } from "@/lib/members/dates";
import { dateOnly } from "@/lib/members/dates";

/** Four numbers and an 8-week strip. Used on the member's Home and on the trainer's profile view. */
export function AttendanceTiles({ stats, points }: { stats: AttendanceStats; points?: number }) {
  const last = stats.lastVisit
    ? stats.daysSinceLast === 0 ? "Today" : stats.daysSinceLast === 1 ? "Yesterday" : `${stats.daysSinceLast} days ago`
    : "Not yet";
  const tiles: [string, React.ReactNode][] = [
    ["Last visit", last],
    ["This week", stats.thisWeek],
    ["Per week", stats.perWeek.toFixed(1)],
    ["Week streak", stats.weekStreak],
  ];
  tiles.push(["Last 30 days", stats.last30]);
  if (points !== undefined) tiles.push(["Points", points]);
  const max = Math.max(3, ...stats.weeks.map((w) => w.count));
  return (
    <div className="flex flex-col gap-3">
      <dl className={tiles.length % 3 === 0 ? "grid grid-cols-3 gap-2" : "grid grid-cols-2 gap-2 sm:grid-cols-5"}>
        {tiles.map(([k, v]) => (
          <div key={k} className="rounded-xl bg-muted/60 px-3 py-2">
            <dt className="text-xs text-muted-foreground">{k}</dt>
            <dd className="text-lg font-semibold tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
      <div aria-label="Visits per week, last 8 weeks" role="img" className="flex h-12 items-end gap-1">
        {stats.weeks.map((w, i) => (
          <div key={w.start} className="flex flex-1 flex-col items-center gap-0.5" title={`Week of ${showDate(dateOnly(w.start))}: ${w.count}`}>
            <div
              className={i === stats.weeks.length - 1 ? "w-full rounded-sm bg-brand" : "w-full rounded-sm bg-brand/40"}
              style={{ height: `${Math.max(2, (w.count / max) * 40)}px` }}
            />
          </div>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">Last 8 weeks, this week on the right. A week counts toward the streak at 2 or more visits.</p>
    </div>
  );
}
