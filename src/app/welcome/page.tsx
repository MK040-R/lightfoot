import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireMember } from "@/lib/auth/context";
import { latestIntake } from "@/lib/intake/read";
import { IntakeForm } from "@/components/intake/intake-form";
import type { GoalKey } from "@/lib/intake/catalogue";
import { ServiceWorker } from "@/components/member/service-worker";
import { saveMyIntake } from "./actions";

export const metadata: Metadata = { title: "A few questions" };

/** The member's own intake: right after sign-up, and again from Me → Update my answers. */
export default async function WelcomePage({ searchParams }: { searchParams: Promise<{ update?: string }> }) {
  const ctx = await requireMember();
  const { update } = await searchParams;
  const current = await latestIntake(ctx, ctx.actor.memberId);
  if (current && !update) redirect("/me");

  return (
    <div className="min-h-dvh bg-background px-4 py-6">
      <ServiceWorker />
      <div className="mx-auto flex max-w-md flex-col gap-4">
        <div>
          <p className="text-xs font-bold text-brand">{ctx.gym.name}</p>
          <h1 className="mt-0.5 text-2xl font-semibold tracking-tight">
            {current ? "Update your answers" : `Welcome, ${ctx.actor.name.split(" ")[0]}`}
          </h1>
          {!current && <p className="mt-1 text-sm text-muted-foreground">Three short steps. It takes about two minutes.</p>}
        </div>
        <IntakeForm
          gymName={ctx.gym.name}
          who="self"
          action={saveMyIntake}
          submitLabel={current ? "Save" : "Finish"}
          initial={current ? { heightCm: current.heightCm, weightKg: current.weightKg, goal: current.goal as GoalKey, goalNote: current.goalNote, conditions: current.conditions } : undefined}
        />
      </div>
    </div>
  );
}
