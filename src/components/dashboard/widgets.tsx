import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { Delta } from "@/lib/dashboard/metrics";
import { showDate } from "@/lib/members/dates";
import { cn } from "@/lib/utils";

/** Headline number, with change against the previous period when there is one. */
export function StatTile({ label, value, sub, delta, href, tone }: {
  label: string;
  value: string | number;
  sub?: string;
  delta?: Delta;
  href?: string;
  tone?: "warn" | "bad";
}) {
  const body = (
    <Card className={cn("h-full gap-1 p-4", href && "hover:bg-muted")}>
      <p className="text-xs font-semibold text-muted-foreground">{label}</p>
      <p className={cn("text-2xl font-semibold tabular-nums", tone === "warn" && "text-warn", tone === "bad" && "text-bad")}>{value}</p>
      {delta && (
        <p className="flex items-center gap-1 text-xs text-muted-foreground">
          {delta.change === null ? (
            <>vs {delta.before} last period</>
          ) : (
            <>
              {delta.change >= 0 ? <ArrowUpRight className="size-3.5" aria-hidden /> : <ArrowDownRight className="size-3.5" aria-hidden />}
              <span className="font-semibold text-foreground">{delta.change >= 0 ? "+" : ""}{delta.change}%</span> vs {delta.before} last period
            </>
          )}
        </p>
      )}
      {sub && <p className="text-xs text-muted-foreground">{sub}</p>}
    </Card>
  );
  return href ? <a href={href} className="block">{body}</a> : body;
}

export function Widget({ title, sub, children, action }: { title: string; sub?: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <Card className="gap-3">
      <CardHeader className="flex flex-row items-start justify-between gap-3">
        <div>
          <CardTitle>{title}</CardTitle>
          {sub && <CardDescription>{sub}</CardDescription>}
        </div>
        {action}
      </CardHeader>
      {children}
    </Card>
  );
}

/**
 * Visits per day: one series, so no legend; one hue (brand); thin bars with rounded tops on a
 * shared baseline, 2px gaps; hover shows the day and count; a table for screen readers.
 */
export function AttendanceChart({ data }: { data: { day: string; n: number }[] }) {
  const max = Math.max(1, ...data.map((d) => d.n));
  const H = 120;
  const label = (day: string) => showDate(new Date(day + "T00:00:00Z"));
  if (data.every((d) => d.n === 0)) {
    return <p className="text-sm text-muted-foreground">No check-ins recorded in this period yet. They appear here once members check in from the app.</p>;
  }
  return (
    <figure>
      <div className="flex h-[140px] items-end gap-[2px] border-b border-border pt-5" aria-hidden>
        {data.map((d) => (
          <div key={d.day} className="group relative flex h-full flex-1 items-end">
            <div
              className="w-full rounded-t-[4px] bg-brand/80 transition-colors group-hover:bg-brand"
              style={{ height: d.n ? Math.max(3, (d.n / max) * H) : 0 }}
            />
            <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 rounded-md border bg-card px-2 py-1 text-xs whitespace-nowrap shadow-sm group-hover:block">
              <span className="font-semibold tabular-nums">{d.n}</span> visits · {label(d.day)}
            </div>
          </div>
        ))}
      </div>
      <figcaption className="mt-1 flex justify-between text-xs text-muted-foreground">
        <span>{label(data[0].day)}</span>
        <span>peak {max} a day</span>
        <span>{label(data[data.length - 1].day)}</span>
      </figcaption>
      <table className="sr-only">
        <caption>Visits per day</caption>
        <thead><tr><th>Day</th><th>Visits</th></tr></thead>
        <tbody>{data.map((d) => <tr key={d.day}><td>{label(d.day)}</td><td>{d.n}</td></tr>)}</tbody>
      </table>
    </figure>
  );
}

/** Horizontal bars with the label and number in text ink beside each bar. */
export function BarList({ rows }: { rows: { label: string; n: number; href?: string }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.n));
  return (
    <ul className="grid gap-2">
      {rows.map((r) => {
        const inner = (
          <>
            <span className="w-24 shrink-0 text-sm">{r.label}</span>
            <span className="relative h-2.5 flex-1 rounded-full bg-muted">
              <span className="absolute inset-y-0 left-0 rounded-full bg-brand/80" style={{ width: `${(r.n / max) * 100}%` }} />
            </span>
            <span className="w-10 text-right text-sm font-semibold tabular-nums">{r.n}</span>
          </>
        );
        return (
          <li key={r.label}>
            {r.href ? <a href={r.href} className="flex items-center gap-3 rounded-md hover:bg-muted">{inner}</a> : <div className="flex items-center gap-3">{inner}</div>}
          </li>
        );
      })}
    </ul>
  );
}
