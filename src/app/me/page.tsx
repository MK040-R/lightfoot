import Link from "next/link";
import { redirect } from "next/navigation";
import { CircleCheck, Footprints, Target } from "lucide-react";
import { PageHeader } from "@/components/shell/app-shell";
import { Alert } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import { InstallCard } from "@/components/member/install-card";
import { WhatsappUs } from "@/components/member/whatsapp-us";
import { MyMembershipCard } from "@/components/sales/member-card";
import { requireMember } from "@/lib/auth/context";
import { latestIntake } from "@/lib/intake/read";
import { SCREEN_COPY } from "@/lib/intake/screen";
import { GOALS } from "@/lib/intake/catalogue";
import { CONSENT_WORDING } from "@/lib/consent/wording";
import { CheckInButton } from "@/components/attendance/check-in-button";
import { AttendanceTiles } from "@/components/attendance/summary";
import { CAN_CHECK_IN, memberAttendance } from "@/lib/attendance/service";

const SCREEN_ALERT = { green: "good", amber: "warn", red: "bad" } as const;

export default async function MemberHome({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  const ctx = await requireMember();
  const intake = await latestIntake(ctx, ctx.actor.memberId);
  if (!intake) redirect("/welcome");
  const { welcome } = await searchParams;
  const [tested, attendance, me, gymRow] = await Promise.all([
    ctx.db.testSession.count({ where: { memberId: ctx.actor.memberId, status: "completed" } }),
    memberAttendance(ctx, ctx.actor.memberId),
    ctx.db.member.findUniqueOrThrow({ where: { id: ctx.actor.memberId }, select: { status: true } }),
    ctx.db.gym.findUniqueOrThrow({ where: { id: ctx.gym.id }, select: { whatsappNumber: true } }),
  ]);
  const goal = GOALS.find((g) => g.key === intake.goal);
  const screen = SCREEN_COPY[intake.screen];

  return (
    <>
      <PageHeader eyebrow={ctx.gym.name} title={`Hi ${ctx.actor.name.split(" ")[0]}`} />
      <div className="flex flex-col gap-3">
        {welcome && (
          <Alert variant="good" className="flex items-center gap-2">
            <CircleCheck className="size-4 shrink-0" aria-hidden /> You&apos;re all set. Your trainer can see your answers now.
          </Alert>
        )}

        {intake.screen !== "green" && (
          <Alert variant={SCREEN_ALERT[intake.screen]}>
            <div className="font-semibold">{screen.title}</div>
            <div className="mt-1 text-sm">{screen.body}</div>
          </Alert>
        )}

        {attendance && CAN_CHECK_IN.includes(me.status) && (
          <Card className="gap-3" aria-label="Check in">
            <CheckInButton done={attendance.stats.lastVisit === attendance.today} />
            <AttendanceTiles stats={attendance.stats} points={attendance.points} />
            <Link href="/me/rewards" className="text-sm font-semibold text-accent-blue">See what your {attendance.points} points get you</Link>
          </Card>
        )}

        {tested === 0 && intake.screen !== "red" && (
          <Card className="gap-2">
            <div className="flex items-center gap-2 font-semibold">
              <Footprints className="size-5 text-brand" aria-hidden /> Next: your movement test
            </div>
            <p className="text-sm">
              On your next visit, your trainer takes you through a few simple moves. You get a report on how well your body moves and what to work on first.
            </p>
            <p className="text-sm text-muted-foreground">{CONSENT_WORDING.test_recording.text()}</p>
          </Card>
        )}

        <MyMembershipCard ctx={ctx} />

        <Card className="gap-1">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-semibold">
              <Target className="size-5 text-brand" aria-hidden /> Your goal
            </div>
            <Link href="/welcome?update=1" className="text-sm font-semibold text-accent-blue">Change</Link>
          </div>
          <p className="text-sm">{goal?.label}{intake.goalNote ? `: ${intake.goalNote}` : ""}</p>
        </Card>

        {gymRow.whatsappNumber && (
          <Card className="flex-row items-center justify-between gap-3" aria-label="Talk to the gym">
            <div className="text-sm"><div className="font-semibold">Questions?</div><div className="text-muted-foreground">Message {ctx.gym.name} on WhatsApp.</div></div>
            <WhatsappUs number={gymRow.whatsappNumber} gymName={ctx.gym.name} text={`Hi, this is ${ctx.actor.name}.`} />
          </Card>
        )}

        <InstallCard appName={ctx.gym.name} />

        <p className="px-1 text-sm text-muted-foreground">Your plan, bookings and progress show up here after your first test.</p>
      </div>
    </>
  );
}
