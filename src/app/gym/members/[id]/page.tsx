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
import { markJoinedAction, reopenLeadAction } from "@/app/gym/members/actions";
import { can } from "@/lib/access";
import { requireStaff } from "@/lib/auth/context";
import { addDays, dayOf, indiaDay, relativeDay, showDate, showDay } from "@/lib/members/dates";
import { formatPhone } from "@/lib/members/format";
import { actionsFor, defaultTrialEnd } from "@/lib/members/lifecycle";
import { STATUS_LABEL, STATUS_VARIANT, eventText, followUpLabel } from "@/lib/members/options";
import { suggestPassword } from "@/lib/members/password";
import { listTrainers, memberProfile } from "@/lib/members/queries";
import { waLink, firstName } from "@/lib/members/whatsapp";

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
  const [trainers, actorNames] = await Promise.all([
    can(ctx.actor, "members.assignTrainer") ? listTrainers(ctx) : Promise.resolve([]),
    ctx.db.staff.findMany({ where: { userId: { in: [...new Set(events.map((e) => e.actorId).filter((x): x is string => !!x))] } }, select: { userId: true, name: true } }),
  ]);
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
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl leading-tight font-semibold tracking-tight">{m.name}</h1>
            <p className="mt-1 text-sm text-muted-foreground">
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
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        {actions.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>{m.status === "closed" ? "Closed lead" : m.status === "trial" ? "Trial" : "Next step"}</CardTitle>
              <CardDescription>
                {m.status === "enquiry" && "Book a free trial. The movement test happens on the trial day."}
                {m.status === "trial" && "Move the trial, mark them as joined, or close the lead."}
                {m.status === "closed" && "Changed their mind? Reopen the lead."}
              </CardDescription>
            </CardHeader>
            {actions.includes("book_trial") && <BookTrialForm memberId={m.id} start={trialStart} end={trialEnd} today={today} moving={m.status === "trial"} />}
            <div className="flex flex-wrap items-center gap-2">
              {actions.includes("mark_joined") && (
                <ActionButton action={markJoinedAction} fields={{ memberId: m.id }} variant="secondary" size="default">Mark as joined</ActionButton>
              )}
              {actions.includes("reopen") && <ActionButton action={reopenLeadAction} fields={{ memberId: m.id }} size="default">Reopen lead</ActionButton>}
            </div>
            {actions.includes("mark_joined") && <p className="text-xs text-muted-foreground">Payments and membership plans arrive with the next update; for now this only marks them as a member.</p>}
            {actions.includes("close") && (
              <details>
                <summary className="cursor-pointer text-sm font-semibold text-muted-foreground">Close this lead</summary>
                <div className="mt-3"><CloseLeadForm memberId={m.id} /></div>
              </details>
            )}
          </Card>
        )}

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

        {owner && (
          <Card>
            <CardHeader>
              <CardTitle>Trainer</CardTitle>
              <CardDescription>Only the assigned trainer sees this member. Changing it keeps their history.</CardDescription>
            </CardHeader>
            {trainers.length ? <AssignTrainerForm memberId={m.id} current={m.trainerId} trainers={trainers} /> : <p className="text-sm text-muted-foreground">Add trainers in Trainers first.</p>}
          </Card>
        )}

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

        <Card>
          <CardHeader><CardTitle>Details</CardTitle></CardHeader>
          <DetailsForm memberId={m.id} name={m.name} phone={m.phone} source={m.source} />
        </Card>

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
