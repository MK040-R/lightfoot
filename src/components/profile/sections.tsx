import { Activity, Footprints, ShieldAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ActionButton } from "@/components/members/action-form";
import { AttendanceTiles } from "@/components/attendance/summary";
import { markVisitAction, removeVisitAction } from "@/app/gym/members/profile-actions";
import { CONDITION_LABELS, GOALS } from "@/lib/intake/catalogue";
import { formatNumber } from "@/lib/member-format";
import { dateOnly, dayOf, showDate, showDay } from "@/lib/members/dates";
import type { profileSections } from "@/lib/profile/queries";

type Sections = NonNullable<Awaited<ReturnType<typeof profileSections>>>;

export const SCREEN_BADGE = {
  green: { variant: "good", label: "Good to go" },
  amber: { variant: "warn", label: "Trainer to check" },
  red: { variant: "bad", label: "Doctor's note needed" },
} as const;

const CONSENT_LABEL: Record<string, string> = {
  data_health: "Details and health answers kept",
  test_recording: "Movement test recorded and stored",
  model_training: "Recordings used to improve scoring",
};

const Row = ({ k, v }: { k: string; v: React.ReactNode }) => (
  <div className="flex justify-between gap-4 text-sm">
    <dt className="text-muted-foreground">{k}</dt>
    <dd className="text-right font-semibold">{v}</dd>
  </div>
);

/** Section heading used as an anchor target by the profile's section chips. */
export function SectionTitle({ id, children }: { id: string; children: React.ReactNode }) {
  return <h2 id={id} className="mt-6 mb-2 scroll-mt-20 text-sm font-bold tracking-wide text-muted-foreground uppercase">{children}</h2>;
}

export function HealthCard({ intake, consents }: Pick<Sections, "intake" | "consents">) {
  if (!intake) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Intake and health</CardTitle>
          <CardDescription>No intake yet. The member fills it in on their phone after signing up (height, weight, goal, health conditions).</CardDescription>
        </CardHeader>
      </Card>
    );
  }
  const goal = GOALS.find((g) => g.key === intake.goal);
  const badge = SCREEN_BADGE[intake.screen];
  const bmi = intake.weightKg / (intake.heightCm / 100) ** 2;
  return (
    <Card>
      <div className="flex items-center justify-between gap-2">
        <CardTitle>Intake and health</CardTitle>
        <Badge variant={badge.variant}>{badge.label}</Badge>
      </div>
      <dl className="grid gap-2">
        <Row k="Height" v={`${formatNumber(intake.heightCm)} cm`} />
        <Row k="Weight" v={`${formatNumber(intake.weightKg)} kg`} />
        <Row k="BMI" v={bmi.toFixed(1)} />
        <Row k="Goal" v={<>{goal?.label}{intake.goalNote ? `: ${intake.goalNote}` : ""}</>} />
      </dl>
      <div>
        <div className="mb-1 text-sm font-semibold">Health conditions</div>
        {intake.conditions.length ? (
          <ul className="grid gap-1 text-sm">
            {intake.conditions.map((c) => (
              <li key={c.key}>{CONDITION_LABELS[c.key] ?? c.key}{c.detail && <span className="text-muted-foreground">: {c.detail}</span>}</li>
            ))}
          </ul>
        ) : <p className="text-sm text-muted-foreground">None reported.</p>}
        {intake.screen === "red" && (
          <p className="mt-2 text-sm text-bad">{intake.clearanceNotedAt ? `Doctor's clearance noted ${showDay(intake.clearanceNotedAt)}.` : "Tests paused until a doctor's note is seen."}</p>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        Answered {showDay(intake.createdAt)} {intake.givenVia === "trainer" ? "with the trainer" : "by the member"}.
      </p>
      <div>
        <div className="mb-1 text-sm font-semibold">Consent</div>
        {consents.length ? (
          <ul className="grid gap-1 text-sm">
            {consents.map((c) => (
              <li key={c.id} className="flex justify-between gap-3">
                <span>{CONSENT_LABEL[c.kind] ?? c.kind}</span>
                <span className={c.granted ? "text-good" : "text-bad"}>{c.granted ? "Yes" : "No"}, {showDay(c.givenAt)}</span>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-muted-foreground">None recorded yet.</p>}
      </div>
    </Card>
  );
}

/**
 * Membership summary. Read-only stand-in until the memberships and payments update lands, which
 * replaces this card (plans, PT packages, payments, renewals).
 */
export function MembershipCard({ subscription, today, self }: Pick<Sections, "subscription" | "today"> & { self?: boolean }) {
  const s = subscription;
  const ends = s ? dayOf(s.endsOn) : null;
  const daysLeft = ends ? Math.round((Date.parse(ends) - Date.parse(today)) / 86_400_000) : null;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Membership</CardTitle>
        {!self && <CardDescription>Plans, payments and renewals arrive with the payments update.</CardDescription>}
      </CardHeader>
      {s ? (
        <dl className="grid gap-2">
          <Row k="Plan" v={s.plan?.name ?? s.package?.name ?? "Imported (no plan)"} />
          <Row k="Started" v={showDate(s.startsOn)} />
          <Row k="Ends" v={<>{showDate(s.endsOn)}{daysLeft !== null && <span className={daysLeft < 0 ? "text-bad" : daysLeft <= 7 ? "text-warn" : "text-muted-foreground"}> ({daysLeft < 0 ? `ended ${-daysLeft} days ago` : daysLeft === 0 ? "today" : `${daysLeft} days left`})</span>}</>} />
          {s.sessionsTotal != null && <Row k="PT sessions" v={`${s.sessionsUsed} of ${s.sessionsTotal} used`} />}
        </dl>
      ) : <p className="text-sm text-muted-foreground">{self ? "Your gym hasn't added your membership in the app yet." : "No membership recorded."}</p>}
    </Card>
  );
}

const METHOD = { app: "App", trainer: "Marked by staff" } as const;

export function AttendanceCard({ memberId, attendance, canMark, staffNames }: {
  memberId: string;
  attendance: Sections["attendance"];
  canMark: boolean;
  staffNames: Map<string, string>;
}) {
  if (!attendance) return null;
  const inToday = attendance.stats.lastVisit === attendance.today;
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <CardTitle>Attendance</CardTitle>
        {canMark && (inToday
          ? <Badge variant="good">In today</Badge>
          : <ActionButton action={markVisitAction} fields={{ memberId }} variant="secondary">Mark visit today</ActionButton>)}
      </div>
      <AttendanceTiles stats={attendance.stats} points={attendance.points} />
      {attendance.recent.length > 0 && (
        <ul className="grid gap-1 text-sm" aria-label="Recent visits">
          {attendance.recent.map((v) => (
            <li key={v.id} className="flex items-center justify-between gap-2">
              <span>{showDate(v.day)} <span className="text-muted-foreground">· {showDay(v.at) === showDate(v.day) ? v.at.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }) : ""} · {METHOD[v.method]}{v.recordedBy && staffNames.get(v.recordedBy) ? ` (${staffNames.get(v.recordedBy)})` : ""}</span></span>
              {canMark && dayOf(v.day) === attendance.today && <ActionButton action={removeVisitAction} fields={{ visitId: v.id }} variant="ghost">Undo</ActionButton>}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/** Placeholder for the movement engine's reports. Only the re-test clock is worked out here. */
export function MovementCard({ movement, today }: Pick<Sections, "movement" | "today">) {
  const due = movement.retestDue;
  const late = due ? Math.round((Date.parse(today) - Date.parse(due)) / 86_400_000) : null;
  return (
    <Card>
      <div className="flex items-center gap-2"><Footprints className="size-5 text-brand" aria-hidden /><CardTitle>Movement</CardTitle></div>
      <dl className="grid gap-2">
        <Row k="Last movement test" v={movement.lastTestDay ? showDate(dateOnly(movement.lastTestDay)) : "Not tested yet"} />
        <Row k="Re-test due" v={due ? <>{showDate(dateOnly(due))}{late !== null && late > 0 && <span className="text-warn"> ({late} days late)</span>}</> : "After the first test"} />
      </dl>
      <div className="rounded-xl border border-dashed p-4 text-center text-sm text-muted-foreground">
        <Activity className="mx-auto mb-1 size-5" aria-hidden />
        Movement reports, scores and test videos appear here once the movement test is connected.
      </div>
    </Card>
  );
}

const RULE_TEXT: Record<string, string> = {
  no_visit: "No visit in 7 days",
  ending_soon: "Membership ends within 7 days, not renewed",
};

/** Open risk flags. The nightly check that raises them arrives with the alerts update. */
export function RiskCard({ riskFlags }: Pick<Sections, "riskFlags">) {
  return (
    <Card>
      <div className="flex items-center gap-2"><ShieldAlert className="size-5 text-warn" aria-hidden /><CardTitle>Risk</CardTitle></div>
      {riskFlags.length ? (
        <ul className="grid gap-1 text-sm">
          {riskFlags.map((r) => <li key={r.id}>{RULE_TEXT[r.rule] ?? r.rule} <span className="text-muted-foreground">· since {showDate(r.raisedOn)}</span></li>)}
        </ul>
      ) : <p className="text-sm text-muted-foreground">No risk flags. The nightly at-risk check (no visit in 7 days, or membership ending and not renewed) arrives with the alerts update.</p>}
    </Card>
  );
}
