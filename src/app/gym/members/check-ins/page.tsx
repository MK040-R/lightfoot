import Link from "next/link";
import { ChevronLeft, QrCode, Search } from "lucide-react";
import { PageHeader } from "@/components/shell/app-shell";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ActionButton } from "@/components/members/action-form";
import { markVisitAction, removeVisitAction } from "@/app/gym/members/profile-actions";
import { findForCheckIn, todaysVisits } from "@/lib/attendance/service";
import { requireStaff } from "@/lib/auth/context";
import { waitingRequests } from "@/lib/rewards/service";
import { WaitingRewards } from "@/components/rewards/waiting";
import { formatPhone } from "@/lib/members/format";
import { STATUS_LABEL } from "@/lib/members/options";

export const metadata = { title: "Check-ins" };

const time = (d: Date) => d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

/** Today's check-ins, and marking someone in by hand (phone without location, no smartphone, GPS fails indoors). */
export default async function CheckInsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const ctx = await requireStaff();
  const owner = ctx.actor.role === "owner";
  const q = (await searchParams).q?.slice(0, 60) ?? "";
  const [today, found, gym, rewards] = await Promise.all([
    todaysVisits(ctx),
    findForCheckIn(ctx, q),
    ctx.db.gym.findFirstOrThrow({ select: { latitude: true, longitude: true } }),
    waitingRequests(ctx),
  ]);
  const pinned = gym.latitude != null && gym.longitude != null;

  return (
    <>
      <p className="mb-3">
        <Link href="/gym/members" className="inline-flex items-center gap-1 text-sm font-semibold text-accent-blue hover:underline">
          <ChevronLeft className="size-4" /> {owner ? "Members" : "My members"}
        </Link>
      </p>
      <PageHeader
        title="Check-ins"
        sub={`${today.length} in today${owner ? "" : " (your members)"}`}
        actions={owner ? <Button asChild variant="outline"><Link href="/print/qr-posters"><QrCode /> Check-in QR poster</Link></Button> : undefined}
      />
      {owner && !pinned && (
        <Alert variant="warn" className="mb-4">
          Members can&apos;t check in from the app until the gym&apos;s location is set. Add latitude and longitude in{" "}
          <Link href="/gym/settings" className="font-semibold underline">Settings, Gym profile</Link>.
        </Alert>
      )}

      {rewards.length > 0 && <div className="mb-4"><WaitingRewards rows={rewards} /></div>}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="gap-3">
          <CardHeader>
            <CardTitle>Mark someone in</CardTitle>
            <CardDescription>For members whose phone can&apos;t check in. One visit a day counts.</CardDescription>
          </CardHeader>
          <form className="flex gap-2" role="search">
            <Input name="q" defaultValue={q} placeholder="Name or phone" aria-label="Search members" autoFocus={!q} />
            <Button type="submit" variant="outline"><Search /> Find</Button>
          </form>
          {q && (
            <ul className="divide-y" aria-label="Search results">
              {found.map((m) => (
                <li key={m.id} className="flex items-center justify-between gap-2 py-2">
                  <Link href={`/gym/members/${m.id}`} className="min-w-0">
                    <div className="font-semibold">{m.name}</div>
                    <div className="text-xs text-muted-foreground">{formatPhone(m.phone)} · {STATUS_LABEL[m.status]}</div>
                  </Link>
                  {m.visits.length ? <Badge variant="good">In today</Badge> : <ActionButton action={markVisitAction} fields={{ memberId: m.id }} variant="secondary">Check in</ActionButton>}
                </li>
              ))}
              {found.length === 0 && <li className="py-2 text-sm text-muted-foreground">No one who can check in matches “{q}”.</li>}
            </ul>
          )}
        </Card>

        <Card className="gap-3">
          <CardHeader><CardTitle>In today</CardTitle></CardHeader>
          <ul className="divide-y" aria-label="Checked in today">
            {today.map((v) => (
              <li key={v.id} className="flex items-center justify-between gap-2 py-2">
                <Link href={`/gym/members/${v.member.id}`} className="min-w-0">
                  <div className="font-semibold">{v.member.name}</div>
                  <div className="text-xs text-muted-foreground">
                    {time(v.at)} · {v.method === "app" ? "App" : "Marked by staff"}{owner && v.member.trainer ? ` · ${v.member.trainer.name}` : ""}
                  </div>
                </Link>
                <ActionButton action={removeVisitAction} fields={{ visitId: v.id }} variant="ghost">Undo</ActionButton>
              </li>
            ))}
            {today.length === 0 && <li className="py-2 text-sm text-muted-foreground">No one yet today.</li>}
          </ul>
        </Card>
      </div>
    </>
  );
}
