import Link from "next/link";
import { CalendarPlus, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/shell/app-shell";
import { BookForm } from "@/components/pt/book-form";
import { HoursForm } from "@/components/pt/hours-form";
import { SessionList } from "@/components/pt/session-list";
import { requireStaff } from "@/lib/auth/context";
import { describeDay, DAYS } from "@/lib/gym-setup/hours";
import { addDays, dateOnly, indiaDay, isDay, showDate } from "@/lib/members/dates";
import { ptRoster, ptTrainers, sessionsBetween } from "@/lib/pt/queries";
import { weekDays, weekStart, weekdayOf } from "@/lib/pt/slots";
import { cn } from "@/lib/utils";

export const metadata = { title: "Schedule" };

type Search = { week?: string; trainer?: string; book?: string; day?: string };

const WEEKDAY = new Intl.DateTimeFormat("en-IN", { weekday: "long", timeZone: "UTC" });

export default async function SchedulePage({ searchParams }: { searchParams: Promise<Search> }) {
  const ctx = await requireStaff();
  const owner = ctx.actor.role === "owner";
  const sp = await searchParams;
  const now = new Date();
  const today = indiaDay(now);
  const monday = weekStart(sp.week && isDay(sp.week) ? sp.week : today);
  const trainers = await ptTrainers(ctx.db);
  const trainerId = owner ? trainers.find((t) => t.id === sp.trainer)?.id : ctx.actor.staffId;
  const [rows, roster] = await Promise.all([
    sessionsBetween(ctx, monday, addDays(monday, 7), { trainerId }),
    ptRoster(ctx, now, trainerId),
  ]);
  const byDay = new Map<string, typeof rows>();
  for (const r of rows) {
    const d = indiaDay(r.startsAt);
    byDay.set(d, [...(byDay.get(d) ?? []), r]);
  }
  const link = (patch: Search) => {
    const p = new URLSearchParams();
    const merged = { week: monday === weekStart(today) ? undefined : monday, trainer: owner ? trainerId : undefined, ...patch };
    for (const [k, v] of Object.entries(merged)) if (v) p.set(k, v);
    const s = p.toString();
    return s ? `/gym/schedule?${s}` : "/gym/schedule";
  };
  const options = roster
    .filter((r) => r.total - r.used - r.booked > 0)
    .map((r) => ({ memberId: r.memberId, left: r.total - r.used - r.booked, label: `${r.name} · ${r.total - r.used - r.booked} to book` }));
  const bookFor = sp.book && sp.book !== "1" ? sp.book : undefined;
  const hoursFor = owner ? trainers.filter((t) => !trainerId || t.id === trainerId) : trainers.filter((t) => t.id === ctx.actor.staffId);
  const sunday = addDays(monday, 6);

  return (
    <>
      <PageHeader
        title="Schedule"
        sub={owner ? "PT sessions for every trainer. Pick a trainer to see their week and hours." : "Your PT sessions. Members book inside your hours; you can book any time."}
        actions={
          <Button asChild variant="outline"><a href="#book"><CalendarPlus /> Book a session</a></Button>
        }
      />

      <div className="grid gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline" size="icon" aria-label="Previous week"><Link href={link({ week: addDays(monday, -7) })}><ChevronLeft /></Link></Button>
          <div className="min-w-44 text-center font-semibold">{showDate(dateOnly(monday))} to {showDate(dateOnly(sunday))}</div>
          <Button asChild variant="outline" size="icon" aria-label="Next week"><Link href={link({ week: addDays(monday, 7) })}><ChevronRight /></Link></Button>
          {monday !== weekStart(today) && <Button asChild variant="ghost" size="sm"><Link href={link({ week: undefined })}>This week</Link></Button>}
          <span className="text-sm text-muted-foreground">{rows.length} session{rows.length === 1 ? "" : "s"}</span>
          {owner && (
            <nav className="ml-auto flex flex-wrap gap-1.5" aria-label="Trainer">
              <Link href={link({ trainer: undefined })} className={cn("rounded-full border px-3 py-1 text-sm font-semibold", !trainerId ? "border-brand bg-brand text-white" : "text-muted-foreground")}>All</Link>
              {trainers.filter((t) => t.role === "trainer").map((t) => (
                <Link key={t.id} href={link({ trainer: t.id })} className={cn("rounded-full border px-3 py-1 text-sm font-semibold", trainerId === t.id ? "border-brand bg-brand text-white" : "text-muted-foreground")}>
                  {t.name.split(" ")[0]}
                </Link>
              ))}
            </nav>
          )}
        </div>

        <Card className="gap-0 p-0">
          {weekDays(monday).map((day) => {
            const list = byDay.get(day) ?? [];
            const isToday = day === today;
            return (
              <section key={day} className="border-b last:border-b-0" aria-label={WEEKDAY.format(dateOnly(day))}>
                <div className={cn("flex items-center justify-between gap-2 px-4 pt-3 pb-1", isToday && "text-brand")}>
                  <h2 className="text-sm font-bold">
                    {WEEKDAY.format(dateOnly(day))} {showDate(dateOnly(day))}{isToday && " · today"}
                  </h2>
                  <span className="text-xs text-muted-foreground">
                    {list.length ? `${list.length} session${list.length === 1 ? "" : "s"}` : ""}
                    {!owner && hoursFor[0]?.hours && <> {list.length ? "· " : ""}hours {describeDay(hoursFor[0].hours[weekdayOf(day)])}</>}
                  </span>
                </div>
                {list.length ? <SessionList rows={list} now={now} showTrainer={owner && !trainerId} empty="" markNext={isToday} /> : <p className="px-4 pb-3 text-sm text-muted-foreground">Nothing booked.</p>}
              </section>
            );
          })}
        </Card>

        <Card id="book" className="scroll-mt-20">
          <CardHeader>
            <CardTitle>Book a session</CardTitle>
            <CardDescription>For a member with a PT package. Repeat weekly to fix their regular days; we stop when the package runs out and skip clashes.</CardDescription>
          </CardHeader>
          <BookForm options={options} today={today} defaultMemberId={bookFor} defaultDay={sp.day && isDay(sp.day) ? sp.day : undefined} />
        </Card>

        {hoursFor.map((t) => (
          <Card key={t.id}>
            <details>
              <summary className="cursor-pointer">
                <span className="text-[17px] font-semibold">{owner ? `${t.name}'s PT hours` : "My PT hours"}</span>
                <span className="block text-sm text-muted-foreground">
                  {!t.hours ? <span className="font-semibold text-warn">Not set yet, so members can&apos;t book online. Open to set them.</span> : <>{t.sessionMins}-minute sessions · {DAYS.filter((d) => t.hours![d].length).length} days a week{!t.ownHours && " · using the gym's opening hours"}</>}
                </span>
              </summary>
              <div className="mt-3">
                <HoursForm trainerId={t.id} initial={t.hours} sessionMins={t.sessionMins} note={t.ownHours ? null : t.hours ? "These are the gym's opening hours. Change them to when you take PT." : "Not set yet. We've filled in common hours; change them and save."} />
              </div>
            </details>
          </Card>
        ))}
      </div>
    </>
  );
}
