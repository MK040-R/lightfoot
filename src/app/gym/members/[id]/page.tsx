import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, MessageCircle, Phone } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ActionButton } from "@/components/members/action-form";
import { FollowUpList } from "@/components/members/follow-up-list";
import {
  AddFollowUpForm, AssignTrainerForm, BookTrialForm, CloseLeadForm, DetailsForm, ResetPasswordForm,
} from "@/components/members/profile-forms";
import { reopenLeadAction } from "@/app/gym/members/actions";
import { can } from "@/lib/access";
import { requireStaff } from "@/lib/auth/context";
import { addDays, dayOf, indiaDay, relativeDay, showDate, showDay } from "@/lib/members/dates";
import { formatPhone, memberCode } from "@/lib/members/format";
import { actionsFor, defaultTrialEnd } from "@/lib/members/lifecycle";
import { STATUS_LABEL, STATUS_VARIANT, eventText, followUpLabel } from "@/lib/members/options";
import { suggestPassword } from "@/lib/members/password";
import { listTrainers, memberProfile } from "@/lib/members/queries";
import { waLink, firstName } from "@/lib/members/whatsapp";
import { Avatar } from "@/components/profile/avatar";
import { IdentityForm } from "@/components/profile/identity-form";
import { Notes } from "@/components/profile/notes";
import { PhotoForm } from "@/components/profile/photo-form";
import { AttendanceCard, HealthCard, MovementCard, RiskCard, SectionTitle } from "@/components/profile/sections";
import { saveIdentityAction, setPhotoAction } from "@/app/gym/members/profile-actions";
import { ageOn, genderLabel } from "@/lib/profile/identity";
import { listNotes } from "@/lib/profile/service";
import { profileSections } from "@/lib/profile/queries";
import { MembershipCard } from "@/components/sales/membership-card";
import { MemberSessionsCard } from "@/components/pt/member-sessions";
import { MemberPlanCard } from "@/components/plans/member-plan-card";

const SECTIONS = [
  ["identity", "Identity"], ["health", "Health"], ["membership", "Membership"], ["trainer", "Trainer"], ["plan", "Plan"],
  ["attendance", "Attendance"], ["movement", "Movement"], ["engagement", "Engagement"],
] as const;

export const metadata = { title: "Member" };

export default async function MemberPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireStaff();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const profile = await memberProfile(ctx, id);
  if (!profile) notFound();
  const { member: m, openFollowUps, doneFollowUps, events } = profile;
  const owner = ctx.actor.role === "owner";
  const now = new Date();
  const today = indiaDay(now);
  const actions = actionsFor(m.status);
  const isLead = ["enquiry", "trial", "closed"].includes(m.status);
  const [trainers, actorNames, sec, notes] = await Promise.all([
    can(ctx.actor, "members.assignTrainer") ? listTrainers(ctx) : Promise.resolve([]),
    ctx.db.staff.findMany({ select: { userId: true, name: true } }),
    profileSections(ctx, id, now),
    listNotes(ctx, id),
  ]);
  if (!sec) notFound();
  const idn = sec.identity;
  const age = idn.dateOfBirth ? ageOn(idn.dateOfBirth, today) : null;
  const nameOf = new Map(actorNames.map((s) => [s.userId, s.name]));
  const trialStart = m.trialStartsOn ? dayOf(m.trialStartsOn) : today;
  const trialEnd = m.trialEndsOn ? dayOf(m.trialEndsOn) : defaultTrialEnd(trialStart);

  return (
    <>
      <p className="mb-3">
        <Link href={isLead && owner ? "/gym/leads" : "/gym/members"} className="inline-flex items-center gap-1 text-sm font-semibold text-accent-blue hover:underline">
          <ChevronLeft className="size-4" /> {isLead && owner ? "Leads" : owner ? "Members" : "My members"}
        </Link>
      </p>

      <Card className="mb-4">
        <div className="flex flex-wrap items-start gap-3">
          <Avatar name={m.name} url={idn.photoUrl} size={64} />
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl leading-tight font-semibold tracking-tight">
              {m.name} <span className="ml-1 align-middle font-mono text-sm font-normal text-muted-foreground">{memberCode(m.gym.memberPrefix, m.memberNo)}</span>
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {[age !== null ? `${age} yrs` : null, genderLabel(idn.gender)].filter(Boolean).join(" · ")}
              {(age !== null || idn.gender) && " · "}
              {formatPhone(m.phone)} · {m.source ?? "Source not recorded"} · added {showDay(m.createdAt)}
              {m.track && <> · {m.track === "pt" ? "PT" : "Plan"} track</>}
            </p>
            <p className="text-sm text-muted-foreground">
              Trainer: {m.trainer ? <b className="text-foreground">{m.trainer.name}</b> : <b className="text-warn">not assigned</b>}
              {m.status === "trial" && m.trialStartsOn && m.trialEndsOn && <> · Trial {showDate(m.trialStartsOn)} to {showDate(m.trialEndsOn)}</>}
              {m.status === "closed" && m.closedReason && <> · Closed: {m.closedReason}</>}
            </p>
          </div>
          <Badge variant={STATUS_VARIANT[m.status]}>{STATUS_LABEL[m.status]}</Badge>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm">
            <a href={waLink(m.phone, `Hi ${firstName(m.name)}, this is ${ctx.gym.name}.`)} target="_blank" rel="noreferrer"><MessageCircle /> WhatsApp</a>
          </Button>
          <Button asChild variant="outline" size="sm"><a href={`tel:${m.phone}`}><Phone /> Call</a></Button>
          {idn.emergency && (
            <Button asChild variant="ghost" size="sm">
              <a href={`tel:${idn.emergency.phone}`}><Phone /> Emergency: {idn.emergency.name}{idn.emergency.relation ? ` (${idn.emergency.relation})` : ""}</a>
            </Button>
          )}
        </div>
        <nav aria-label="Profile sections" className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
          {SECTIONS.map(([key, label]) => (
            <a key={key} href={`#${key}`} className="shrink-0 rounded-full border bg-card px-3 py-1 text-xs font-semibold text-muted-foreground hover:bg-muted">{label}</a>
          ))}
        </nav>
      </Card>

      {actions.length > 0 && <div className="grid gap-4 lg:grid-cols-2">
        {actions.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>{m.status === "closed" ? "Closed lead" : m.status === "trial" ? "Trial" : "Next step"}</CardTitle>
              <CardDescription>
                {m.status === "enquiry" && "Book a free trial. The movement test happens on the trial day."}
                {m.status === "trial" && "Move the trial, sign them up, or close the lead."}
                {m.status === "closed" && "Changed their mind? Reopen the lead."}
              </CardDescription>
            </CardHeader>
            {actions.includes("book_trial") && <BookTrialForm memberId={m.id} start={trialStart} end={trialEnd} today={today} moving={m.status === "trial"} />}
            <div className="flex flex-wrap items-center gap-2">
              {actions.includes("mark_joined") && (
                can(ctx.actor, "sales.sell") && <Button asChild variant="secondary"><Link href={`/gym/members/${m.id}/sell`}>Join and pay</Link></Button>
              )}
              {actions.includes("reopen") && <ActionButton action={reopenLeadAction} fields={{ memberId: m.id }} size="default">Reopen lead</ActionButton>}
            </div>
            {actions.includes("close") && (
              <details>
                <summary className="cursor-pointer text-sm font-semibold text-muted-foreground">Close this lead</summary>
                <div className="mt-3"><CloseLeadForm memberId={m.id} /></div>
              </details>
            )}
          </Card>
        )}
      </div>}

      <SectionTitle id="identity">Identity</SectionTitle>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Details</CardTitle></CardHeader>
          <div className="flex items-center gap-3">
            <Avatar name={m.name} url={idn.photoUrl} size={48} />
            <PhotoForm action={setPhotoAction} memberId={m.id} hasPhoto={idn.hasPhoto} />
          </div>
          <DetailsForm memberId={m.id} name={m.name} phone={m.phone} source={m.source} />
        </Card>
        <Card>
          <CardHeader><CardTitle>Personal</CardTitle><CardDescription>Date of birth, gender and who to call in an emergency.</CardDescription></CardHeader>
          <IdentityForm action={saveIdentityAction} memberId={m.id} dateOfBirth={idn.dateOfBirth} gender={idn.gender} emergency={idn.emergency} today={today} />
        </Card>
        {can(ctx.actor, "member.resetPassword") && (
          <Card>
            <CardHeader>
              <CardTitle>App login</CardTitle>
              <CardDescription>
                {m.userId
                  ? "They sign in with their phone number and password. Forgot it? Set a new one here."
                  : "No login yet. Set a password so they can sign in with their phone number."}
              </CardDescription>
            </CardHeader>
            <ResetPasswordForm memberId={m.id} hasLogin={!!m.userId} suggestion={suggestPassword()} />
          </Card>
        )}
      </div>

      <SectionTitle id="health">Health</SectionTitle>
      <div className="grid gap-4 lg:grid-cols-2">
        <HealthCard intake={sec.intake} consents={sec.consents} />
      </div>

      <SectionTitle id="membership">Membership</SectionTitle>
      <div className="grid gap-4 lg:grid-cols-2">
        {!isLead && <MembershipCard ctx={ctx} member={m} />}
      </div>

      <SectionTitle id="trainer">Trainer and PT</SectionTitle>
      <div className="grid gap-4 lg:grid-cols-2">
        {!owner && <Card>
          <CardHeader>
            <CardTitle>{m.trainer ? m.trainer.name : "No trainer yet"}</CardTitle>
            <CardDescription>{m.track === "pt" ? "Personal training track." : m.track === "plan" ? "Plan track (trains on their own plan)." : "Track is set when they join on a plan or PT package."}</CardDescription>
          </CardHeader>
        </Card>}
        {owner && (
          <Card>
            <CardHeader>
              <CardTitle>Trainer</CardTitle>
              <CardDescription>{m.track === "pt" ? "Personal training track. " : m.track === "plan" ? "Plan track. " : ""}Only the assigned trainer sees this member. Changing it keeps their history.</CardDescription>
            </CardHeader>
            {trainers.length ? <AssignTrainerForm memberId={m.id} current={m.trainerId} trainers={trainers} /> : <p className="text-sm text-muted-foreground">Add trainers in Trainers first.</p>}
          </Card>
        )}
        {!isLead && <MemberSessionsCard ctx={ctx} memberId={m.id} now={now} />}
      </div>

      {!isLead && (
        <>
          <SectionTitle id="plan">Workout plan</SectionTitle>
          <div className="grid gap-4 lg:grid-cols-2">
            <MemberPlanCard ctx={ctx} memberId={m.id} />
          </div>
        </>
      )}

      <SectionTitle id="attendance">Attendance</SectionTitle>
      <div className="grid gap-4 lg:grid-cols-2">
        <AttendanceCard memberId={m.id} attendance={sec.attendance} canMark={can(ctx.actor, "attendance.mark")} staffNames={nameOf} />
      </div>

      <SectionTitle id="movement">Movement</SectionTitle>
      <div className="grid gap-4 lg:grid-cols-2">
        <MovementCard movement={sec.movement} today={sec.today} />
      </div>

      <SectionTitle id="engagement">Engagement</SectionTitle>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="gap-3">
          <CardHeader><CardTitle>Notes</CardTitle></CardHeader>
          <Notes memberId={m.id} notes={notes} me={ctx.actor.userId} owner={owner} now={now} />
        </Card>
        <Card className="gap-3">
          <CardHeader>
            <CardTitle>Follow-ups</CardTitle>
            <CardDescription>{openFollowUps.length ? `${openFollowUps.length} open` : "None open"}</CardDescription>
          </CardHeader>
          <FollowUpList rows={openFollowUps} member={m} gymName={ctx.gym.name} now={now} empty="No follow-ups open." />
          <AddFollowUpForm memberId={m.id} defaultDay={addDays(today, 1)} today={today} />
          {doneFollowUps.length > 0 && (
            <div className="text-xs text-muted-foreground">
              Done: {doneFollowUps.map((f) => `${followUpLabel(f.kind)} (${f.doneAt ? showDay(f.doneAt) : ""})`).join(", ")}
            </div>
          )}
        </Card>
        <RiskCard riskFlags={sec.riskFlags} />
        <Card className="gap-2">
          <CardHeader><CardTitle>Activity</CardTitle></CardHeader>
          <ul className="grid gap-1.5 text-sm" aria-label="Activity">
            {events.map((e) => {
              const text = eventText(e.type, e.data as Record<string, unknown>);
              if (!text) return null;
              const who = e.actorId ? nameOf.get(e.actorId) : null;
              return (
                <li key={e.id} className="flex gap-2">
                  <span className="w-24 shrink-0 text-xs text-muted-foreground tabular-nums">{relativeDay(e.at, now)}</span>
                  <span>{text}{who && <span className="text-muted-foreground"> · {who}</span>}</span>
                </li>
              );
            })}
            {events.length === 0 && <li className="text-muted-foreground">Nothing yet.</li>}
          </ul>
        </Card>
      </div>
    </>
  );
}
