import Link from "next/link";
import { CalendarPlus, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { AlertList, type AlertListRow } from "@/components/alerts/alert-list";
import { StatTile } from "@/components/dashboard/widgets";
import { dateOnly, showDate } from "@/lib/members/dates";
import { firstName, waLink } from "@/lib/members/whatsapp";
import type { RosterRow, SessionRow } from "@/lib/pt/queries";
import { showTime } from "@/lib/pt/slots";
import { SessionList } from "./session-list";

export type MyDayData = {
  today: SessionRow[];
  tomorrow: SessionRow[];
  weekCount: number;
  toBook: RosterRow[];
  low: RosterRow[];
  alerts: AlertListRow[];
  trainerName: string;
  gymName: string;
};

/** Trainer home: today's PT sessions first, then who to book, who to renew, then nudges. */
export function MyDay({ d, now }: { d: MyDayData; now: Date }) {
  const live = d.today.filter((s) => s.status !== "cancelled");
  const done = live.filter((s) => s.status === "attended").length;
  const next = live.find((s) => s.status === "booked" && s.endsAt > now);
  const toMark = live.filter((s) => s.status === "booked" && s.endsAt < now).length;
  const me = firstName(d.trainerName);

  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="PT sessions today" value={live.length} sub={live.length ? `${done} done${toMark ? `, ${toMark} to mark` : ""}` : "Nothing booked"} tone={toMark ? "warn" : undefined} />
        <StatTile label="Next session" value={next ? showTime(next.startsAt) : "None"} sub={next ? next.member.name : d.tomorrow.length ? `Tomorrow first at ${showTime(d.tomorrow[0]!.startsAt)}` : "Free for the rest of the day"} />
        <StatTile label="Booked this week" value={d.weekCount} sub="Mon to Sun" href="/gym/schedule" />
        <StatTile label="To book" value={d.toBook.length} sub="PT members with nothing booked" tone={d.toBook.length ? "warn" : undefined} />
      </div>

      <Card className="gap-0 p-0">
        <CardHeader className="flex flex-row items-start justify-between gap-3 p-4 pb-2">
          <div>
            <CardTitle>Today&apos;s sessions</CardTitle>
            <CardDescription>Done and No-show each use one session from the package. Cancel uses none.</CardDescription>
          </div>
          <Button asChild size="sm" variant="outline"><Link href="/gym/schedule?book=1"><CalendarPlus /> Book</Link></Button>
        </CardHeader>
        <SessionList rows={d.today} now={now} empty="No PT sessions today." />
        {d.tomorrow.length > 0 && (
          <p className="border-t px-4 py-3 text-sm text-muted-foreground">
            Tomorrow: {d.tomorrow.length} session{d.tomorrow.length === 1 ? "" : "s"}, {d.tomorrow.map((s) => `${showTime(s.startsAt)} ${firstName(s.member.name)}`).join(", ")}.{" "}
            <Link href="/gym/schedule" className="font-semibold underline">Week view</Link>
          </p>
        )}
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="gap-0 p-0">
          <CardHeader className="p-4 pb-2">
            <CardTitle>Book these</CardTitle>
            <CardDescription>PT members with sessions left and nothing booked in the next 7 days.</CardDescription>
          </CardHeader>
          <ul className="divide-y" aria-label="Members to book">
            {d.toBook.map((r) => (
              <li key={r.memberId} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <div className="min-w-36 flex-1">
                  <Link href={`/gym/members/${r.memberId}`} className="font-semibold hover:underline">{r.name}</Link>
                  <div className="text-xs text-muted-foreground">
                    {r.total - r.used - r.booked} of {r.total} unbooked · ends {showDate(dateOnly(r.endsOn))}
                    {r.next && <> · next {showDate(r.next)}</>}
                  </div>
                </div>
                <a
                  href={waLink(r.phone, `Hi ${firstName(r.name)}, shall we fix your next PT sessions? Tell me the days and times that suit you. ${me}`)}
                  target="_blank" rel="noreferrer" aria-label={`Message ${r.name} on WhatsApp`}
                  className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-accent-blue hover:bg-muted"
                >
                  <MessageCircle className="size-4" /> Ask
                </a>
                <Button asChild size="sm" variant="outline"><Link href={`/gym/schedule?book=${r.memberId}`}>Book</Link></Button>
              </li>
            ))}
            {d.toBook.length === 0 && <li className="px-4 py-3 text-sm text-muted-foreground">Everyone has a session coming up.</li>}
          </ul>
        </Card>

        <Card className="gap-0 p-0">
          <CardHeader className="p-4 pb-2">
            <CardTitle>Running low</CardTitle>
            <CardDescription>Two sessions or fewer left, or the package ends this week. Good time to talk renewal.</CardDescription>
          </CardHeader>
          <ul className="divide-y" aria-label="Packages running low">
            {d.low.map((r) => (
              <li key={r.memberId} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <div className="min-w-36 flex-1">
                  <Link href={`/gym/members/${r.memberId}`} className="font-semibold hover:underline">{r.name}</Link>
                  <div className="text-xs text-muted-foreground">{r.pkgName} · {r.total - r.used} of {r.total} left · ends {showDate(dateOnly(r.endsOn))}</div>
                </div>
                <a
                  href={waLink(r.phone, `Hi ${firstName(r.name)}, you have ${r.total - r.used} PT session${r.total - r.used === 1 ? "" : "s"} left. Want to keep going? I can set up your next package so we don't lose momentum. ${me}`)}
                  target="_blank" rel="noreferrer" aria-label={`Message ${r.name} about renewing`}
                  className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-accent-blue hover:bg-muted"
                >
                  <MessageCircle className="size-4" /> Renew
                </a>
                <Button asChild size="sm" variant="outline"><Link href={`/gym/members/${r.memberId}/sell?mode=pt`}>Sell PT</Link></Button>
              </li>
            ))}
            {d.low.length === 0 && <li className="px-4 py-3 text-sm text-muted-foreground">No packages about to run out.</li>}
          </ul>
        </Card>
      </div>

      <Card className="gap-0 p-0">
        <CardHeader className="p-4 pb-2">
          <CardTitle>Nudges</CardTitle>
          <CardDescription>Members who haven&apos;t visited, trials ending, renewals due.</CardDescription>
        </CardHeader>
        <AlertList rows={d.alerts} now={now} empty="All caught up. Nice." />
        <p className="border-t px-4 py-3 text-xs text-muted-foreground">
          <Link href="/gym/alerts?view=snoozed" className="underline">Snoozed</Link> · <Link href="/gym/alerts?view=closed" className="underline">Closed</Link>
        </p>
      </Card>
    </div>
  );
}
