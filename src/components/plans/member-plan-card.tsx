import Link from "next/link";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ActionButton, ActionForm } from "@/components/members/action-form";
import { Select } from "@/components/members/fields";
import { can } from "@/lib/access";
import { showDate, showDay } from "@/lib/members/dates";
import type { StaffCtx } from "@/lib/memberships/service";
import { listTemplates, recentWorkouts } from "@/lib/plans/queries";
import { currentPlan } from "@/lib/plans/service";
import { assignPlanAction, removeMemberPlanAction } from "@/app/gym/plans/actions";
import { PlanView } from "./plan-view";

/** Workout plan on a member's profile: what they're on, what they've logged, and change it. */
export async function MemberPlanCard({ ctx, memberId }: { ctx: StaffCtx; memberId: string }) {
  const [cur, logs, templates] = await Promise.all([currentPlan(ctx.db, memberId), recentWorkouts(ctx, memberId), listTemplates(ctx)]);
  const canAssign = can(ctx.actor, "plans.assign");
  return (
    <Card className="lg:col-span-2">
      <CardHeader>
        <CardTitle>{cur ? cur.name : "No workout plan"}</CardTitle>
        <CardDescription>
          {cur
            ? <>Given {cur.approvedAt ? showDay(cur.approvedAt) : ""}. {logs.length ? `Last workout logged ${showDate(logs[0]!.date)}.` : "No workouts logged yet."}{cur.templateId && <> <Link href={`/gym/plans/${cur.templateId}`} className="font-semibold text-accent-blue">Open plan</Link></>}</>
            : "Give them one of your plans. They see it in their app and tick off each workout."}
        </CardDescription>
      </CardHeader>
      {cur && <details><summary className="cursor-pointer text-sm font-semibold">Show the plan</summary><div className="mt-3"><PlanView content={cur.plan} /></div></details>}
      {logs.length > 0 && (
        <ul className="grid gap-1 text-sm" aria-label="Logged workouts">
          {logs.map((l) => {
            const d = l.exercisesDone as { dayName?: string; items?: unknown[] };
            return <li key={l.id}>{showDate(l.date)} · {d.dayName ?? "Workout"} · {d.items?.length ?? 0} exercises · {l.location === "home" ? "at home" : "at the gym"}</li>;
          })}
        </ul>
      )}
      {canAssign && (
        <div className="flex flex-wrap items-end gap-3">
          {templates.length ? (
            <ActionForm action={assignPlanAction} submit={cur ? "Change plan" : "Give plan"} className="flex-row flex-wrap items-end" size="sm" variant="outline">
              <input type="hidden" name="memberId" value={memberId} />
              <Select name="id" aria-label="Plan" className="h-9 max-w-72" defaultValue={cur?.templateId ?? templates[0]!.id}>
                {templates.map((t) => <option key={t.id} value={t.id}>{t.name}{t.mine ? "" : ` (${t.author})`}</option>)}
              </Select>
            </ActionForm>
          ) : (
            <Link href="/gym/plans/new" className="text-sm font-semibold text-accent-blue">Build your first plan</Link>
          )}
          {cur && <ActionButton action={removeMemberPlanAction} fields={{ memberId }} variant="ghost">Remove plan</ActionButton>}
        </div>
      )}
    </Card>
  );
}
