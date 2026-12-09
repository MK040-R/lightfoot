import Link from "next/link";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/shell/app-shell";
import { Badge } from "@/components/ui/badge";
import { Card, CardTitle } from "@/components/ui/card";
import { requireMember } from "@/lib/auth/context";
import { latestIntake } from "@/lib/intake/read";
import { CONDITION_LABELS, GOALS } from "@/lib/intake/catalogue";
import { CONSENT_WORDING } from "@/lib/consent/wording";
import { formatDate, formatNumber, formatPhone } from "@/lib/member-format";
import { PasswordForm } from "./password-form";
import { Avatar } from "@/components/profile/avatar";
import { IdentityForm } from "@/components/profile/identity-form";
import { PhotoForm } from "@/components/profile/photo-form";
import { AttendanceTiles } from "@/components/attendance/summary";
import { MembershipCard } from "@/components/profile/sections";
import { profileSections } from "@/lib/profile/queries";
import { saveMyIdentityAction, setMyPhotoAction } from "./identity-actions";

export const metadata = { title: "Me" };

const SCREEN_BADGE = {
  green: { variant: "good", label: "Good to go" },
  amber: { variant: "warn", label: "Trainer to check" },
  red: { variant: "bad", label: "Doctor's note needed" },
} as const;

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 text-sm">
      <dt className="text-muted-foreground">{k}</dt>
      <dd className="text-right font-semibold">{v}</dd>
    </div>
  );
}

export default async function ProfilePage() {
  const ctx = await requireMember();
  const [me, intake, dataConsent, sec] = await Promise.all([
    ctx.db.member.findUniqueOrThrow({ where: { id: ctx.actor.memberId }, select: { name: true, phone: true } }),
    latestIntake(ctx, ctx.actor.memberId),
    ctx.db.consent.findFirst({ where: { memberId: ctx.actor.memberId, kind: "data_health", granted: true }, orderBy: { givenAt: "desc" } }),
    profileSections(ctx, ctx.actor.memberId),
  ]);
  if (!intake || !sec) redirect("/welcome");
  const idn = sec.identity;
  const goal = GOALS.find((g) => g.key === intake.goal);
  const badge = SCREEN_BADGE[intake.screen];

  return (
    <>
      <PageHeader title="Me" />
      <div className="flex flex-col gap-3">
        <Card>
          <div className="flex items-center gap-3">
            <Avatar name={me.name} url={idn.photoUrl} size={64} />
            <PhotoForm action={setMyPhotoAction} hasPhoto={idn.hasPhoto} />
          </div>
          <dl className="grid gap-2">
            <Row k="Name" v={me.name} />
            <Row k="Phone" v={formatPhone(me.phone)} />
            <Row k="Gym" v={ctx.gym.name} />
          </dl>
        </Card>

        <Card>
          <CardTitle>Personal details</CardTitle>
          <IdentityForm action={saveMyIdentityAction} dateOfBirth={idn.dateOfBirth} gender={idn.gender} emergency={idn.emergency} today={sec.today} self />
        </Card>

        {sec.attendance && (
          <Card>
            <CardTitle>Your visits</CardTitle>
            <AttendanceTiles stats={sec.attendance.stats} points={sec.attendance.points} />
          </Card>
        )}

        <MembershipCard subscription={sec.subscription} today={sec.today} self />

        <Card>
          <div className="flex items-center justify-between">
            <CardTitle>About you</CardTitle>
            <Link href="/welcome?update=1" className="text-sm font-semibold text-accent-blue">Update my answers</Link>
          </div>
          <dl className="grid gap-2">
            <Row k="Height" v={`${formatNumber(intake.heightCm)} cm`} />
            <Row k="Weight" v={`${formatNumber(intake.weightKg)} kg`} />
            <Row k="Goal" v={goal?.label} />
            {intake.goalNote && <Row k="Training for" v={intake.goalNote} />}
          </dl>
          <p className="text-xs text-muted-foreground">Last updated {formatDate(intake.createdAt)}</p>
        </Card>

        <Card>
          <div className="flex items-center justify-between">
            <CardTitle>Health answers</CardTitle>
            <Badge variant={badge.variant}>{badge.label}</Badge>
          </div>
          {intake.conditions.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nothing to note.</p>
          ) : (
            <ul className="grid gap-1 text-sm">
              {intake.conditions.map((c) => (
                <li key={c.key}>
                  {CONDITION_LABELS[c.key] ?? c.key}
                  {c.detail && <span className="text-muted-foreground">: {c.detail}</span>}
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="gap-2">
          <CardTitle>Privacy</CardTitle>
          {dataConsent && (
            <p className="text-sm">
              You agreed on {formatDate(dataConsent.givenAt)} that {ctx.gym.name} and Lightfoot keep your details and health answers to plan your training.
            </p>
          )}
          <p className="text-sm">{CONSENT_WORDING.test_recording.text()}</p>
          <p className="text-sm text-muted-foreground">To delete your answers or test recordings, ask your trainer or the gym owner.</p>
        </Card>

        <Card>
          <CardTitle>Password</CardTitle>
          <PasswordForm />
        </Card>
      </div>
    </>
  );
}
