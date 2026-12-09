import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, Copy, Pencil } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ActionButton } from "@/components/members/action-form";
import { PageHeader } from "@/components/shell/app-shell";
import { AssignForm } from "@/components/plans/assign-form";
import { PlanEditor } from "@/components/plans/plan-editor";
import { PlanView } from "@/components/plans/plan-view";
import { requireStaff } from "@/lib/auth/context";
import { GOALS } from "@/lib/intake/catalogue";
import { showDay } from "@/lib/members/dates";
import { LEVELS, pickerOptions } from "@/lib/plans/content";
import { assignableMembers, getTemplate, gymItemKeys, shareTargets } from "@/lib/plans/queries";
import { archivePlanAction, copyPlanAction } from "../actions";

export const metadata = { title: "Plan" };

export default async function PlanPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ edit?: string }> }) {
  const ctx = await requireStaff();
  const { id } = await params;
  const t = await getTemplate(ctx, id);
  if (!t) notFound();
  const editing = (await searchParams).edit === "1" && t.editable;
  const back = <Link href="/gym/plans" className="mb-2 inline-flex items-center gap-1 text-sm font-semibold text-muted-foreground hover:text-foreground"><ChevronLeft className="size-4" /> Plans</Link>;

  if (editing) {
    const [keys, trainers] = await Promise.all([gymItemKeys(ctx), shareTargets(ctx)]);
    return (
      <>
        {back}
        <PageHeader title={`Edit ${t.name}`} sub={t.members.length ? `${t.members.length} member${t.members.length === 1 ? " is" : "s are"} on this plan. They keep their copy; give it to them again to send the changes.` : undefined} />
        <PlanEditor
          options={pickerOptions(keys)}
          trainers={trainers.filter((s) => s.id !== t.authorId).map((s) => ({ id: s.id, name: s.name }))}
          initial={{ id: t.id, name: t.name, goal: t.goal, level: t.level, notes: t.notes ?? "", content: t.content, sharing: t.sharing as "private", sharedWith: t.sharedWith }}
        />
      </>
    );
  }

  const members = await assignableMembers(ctx);
  const sharedNames = t.sharing === "some" ? (await shareTargets(ctx)).filter((s) => t.sharedWith.includes(s.id)).map((s) => s.name) : [];
  return (
    <>
      {back}
      <PageHeader
        title={t.name}
        sub={[
          LEVELS.find((l) => l.key === t.level)?.label,
          t.goal && GOALS.find((g) => g.key === t.goal)?.label,
          `by ${t.author.name}`,
          t.sharing === "gym" ? "shared with the whole gym" : t.sharing === "some" ? `shared with ${sharedNames.join(", ")}` : "only you and the owner see it",
        ].filter(Boolean).join(" · ")}
        actions={
          <>
            {t.editable && <Button asChild variant="outline"><Link href={`/gym/plans/${t.id}?edit=1`}><Pencil /> Edit</Link></Button>}
            <ActionButton action={copyPlanAction} fields={{ id: t.id }} size="default"><Copy /> Make a copy</ActionButton>
          </>
        }
      />
      <div className="grid gap-4">
        {t.archived && <Card className="border-warn/40 bg-warn/5"><p className="text-sm">This plan is archived. Members already on it keep their copy.</p></Card>}
        <Card>
          {t.notes && <p className="text-sm">{t.notes}</p>}
          <PlanView content={t.content} cues />
        </Card>
        <div className="grid gap-4 lg:grid-cols-2">
          {!t.archived && (
            <Card>
              <CardHeader>
                <CardTitle>Give to members</CardTitle>
                <CardDescription>They see it under Plan in their app and can tick off each workout.</CardDescription>
              </CardHeader>
              <AssignForm planId={t.id} planName={t.name} members={members} />
            </Card>
          )}
          <Card className="gap-0 p-0">
            <CardHeader className="p-4 pb-1">
              <CardTitle>On this plan</CardTitle>
              <CardDescription>{ctx.actor.role === "owner" ? "All members on it." : "Your members on it."}</CardDescription>
            </CardHeader>
            <ul className="divide-y">
              {t.members.map((m) => (
                <li key={m.id} className="flex items-center gap-2 px-4 py-2.5 text-sm">
                  <Link href={`/gym/members/${m.id}`} className="flex-1 font-medium hover:underline">{m.name}</Link>
                  {m.since && <Badge variant="outline">since {showDay(m.since)}</Badge>}
                </li>
              ))}
              {!t.members.length && <li className="px-4 py-3 text-sm text-muted-foreground">Nobody yet.</li>}
            </ul>
          </Card>
        </div>
        {t.editable && (
          <div>
            <ActionButton action={archivePlanAction} fields={{ id: t.id, restore: t.archived ? "1" : "0" }} variant="ghost">{t.archived ? "Restore plan" : "Archive plan"}</ActionButton>
          </div>
        )}
      </div>
    </>
  );
}
