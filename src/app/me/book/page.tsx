import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ActionButton } from "@/components/members/action-form";
import { PageHeader } from "@/components/shell/app-shell";
import { RULES } from "@/config/rules";
import { requireMember } from "@/lib/auth/context";
import { addDays, dateOnly, indiaDay, isDay, relativeDay, showDate } from "@/lib/members/dates";
import { memberPt } from "@/lib/pt/queries";
import { memberFreeSlots } from "@/lib/pt/service";
import { showTime } from "@/lib/pt/slots";
import { cn } from "@/lib/utils";
import { memberBookAction, memberCancelAction } from "./actions";

export const metadata = { title: "Book" };

const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const DOW = new Intl.DateTimeFormat("en-IN", { weekday: "short", timeZone: "UTC" });
const STATUS = { attended: ["Done", "good"], no_show: ["Missed", "bad"], cancelled: ["Cancelled", "outline"], booked: ["Booked", "default"] } as const;

export default async function BookPage({ searchParams }: { searchParams: Promise<{ day?: string }> }) {
  const ctx = await requireMember();
  const now = new Date();
  const today = indiaDay(now);
  const { pkg, upcoming, past } = await memberPt(ctx, now);
  const days = Array.from({ length: 8 }, (_, i) => addDays(today, i));
  const want = (await searchParams).day;
  const day = want && isDay(want) && days.includes(want) ? want : days[0]!;
  const { starts } = pkg ? await memberFreeSlots(ctx, day, now) : { starts: [] };
  const toBook = pkg ? pkg.total - pkg.used - pkg.booked : 0;

  return (
    <>
      <PageHeader title="Book" sub={pkg ? `PT with ${pkg.trainer ?? "your trainer"}` : undefined} />
      <div className="grid gap-4">
        {!pkg ? (
          <Card>
            <CardHeader>
              <CardTitle>No PT sessions</CardTitle>
              <CardDescription>Personal training gets you a trainer for every session and a plan built around your movement test. Ask at the desk about a PT package.</CardDescription>
            </CardHeader>
          </Card>
        ) : (
          <>
            <Card className="gap-2">
              <div className="flex items-baseline justify-between gap-2">
                <CardTitle>{pkg.name}</CardTitle>
                <span className="text-sm text-muted-foreground">until {showDate(dateOnly(pkg.endsOn))}</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
                <div className="h-full bg-brand" style={{ width: `${(pkg.used / Math.max(pkg.total, 1)) * 100}%` }} />
              </div>
              <p className="text-sm">
                <b>{pkg.total - pkg.used}</b> of {pkg.total} sessions left · {pkg.booked} booked · {toBook} to book
              </p>
            </Card>

            <Card className="gap-0 p-0">
              <CardHeader className="p-4 pb-2"><CardTitle>Coming up</CardTitle></CardHeader>
              <ul className="divide-y">
                {upcoming.map((s) => {
                  const canCancel = s.slot.startsAt.getTime() - now.getTime() >= RULES.pt.memberCancelNoticeMins * 60_000;
                  return (
                    <li key={s.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                      <div className="flex-1">
                        <div className="font-semibold">{cap(relativeDay(s.slot.startsAt, now))} · {showTime(s.slot.startsAt)}</div>
                        <div className="text-xs text-muted-foreground">{showDate(s.slot.startsAt)} with {s.slot.trainer.name}</div>
                      </div>
                      {canCancel ? (
                        <ActionButton action={memberCancelAction} fields={{ bookingId: s.id }} variant="ghost">Cancel</ActionButton>
                      ) : (
                        <span className="text-xs text-muted-foreground">Can&apos;t make it? Message your trainer.</span>
                      )}
                    </li>
                  );
                })}
                {upcoming.length === 0 && <li className="px-4 py-3 text-sm text-muted-foreground">Nothing booked. Pick a time below.</li>}
              </ul>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Book a session</CardTitle>
                <CardDescription>
                  {toBook > 0 ? `Free times with ${pkg.trainer ?? "your trainer"}. You can cancel up to ${RULES.pt.memberCancelNoticeMins / 60} hours before.` : "All your sessions are booked."}
                </CardDescription>
              </CardHeader>
              {toBook > 0 && (
                <>
                  <nav className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1" aria-label="Day">
                    {days.map((d) => (
                      <Link
                        key={d} href={`/me/book?day=${d}`} scroll={false}
                        className={cn("grid min-w-14 place-items-center rounded-xl border px-2 py-1.5 text-center", d === day ? "border-brand bg-brand text-white" : "text-muted-foreground")}
                      >
                        <span className="text-[11px] font-semibold uppercase">{d === today ? "Today" : DOW.format(dateOnly(d))}</span>
                        <span className="text-lg font-semibold leading-tight">{Number(d.slice(8))}</span>
                      </Link>
                    ))}
                  </nav>
                  <div className="flex flex-wrap gap-2" aria-label="Free times">
                    {starts.map((s) => (
                      <ActionButton key={s.toISOString()} action={memberBookAction} fields={{ startsAt: s.toISOString() }} variant="outline" pending="Booking…">
                        {showTime(s)}
                      </ActionButton>
                    ))}
                    {starts.length === 0 && <p className="text-sm text-muted-foreground">No free times on this day. Try another.</p>}
                  </div>
                </>
              )}
            </Card>
          </>
        )}

        {past.length > 0 && (
          <Card className="gap-0 p-0">
            <CardHeader className="p-4 pb-2"><CardTitle>Recent</CardTitle></CardHeader>
            <ul className="divide-y">
              {past.map((s) => (
                <li key={s.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                  <span className="flex-1">{showDate(s.slot.startsAt)} · {showTime(s.slot.startsAt)} with {s.slot.trainer.name}</span>
                  <Badge variant={STATUS[s.status][1]}>{s.status === "booked" ? "Waiting for trainer" : STATUS[s.status][0]}</Badge>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
    </>
  );
}
