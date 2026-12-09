import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireMember } from "@/lib/auth/context";
import { latestIntake } from "@/lib/intake/read";
import { IntakeForm } from "@/components/intake/intake-form";
import type { GoalKey } from "@/lib/intake/catalogue";
import { ServiceWorker } from "@/components/member/service-worker";
import { saveMyIntake } from "./actions";
import { brandById } from "@/lib/brand";
import { GymMark, PoweredBy, markProps } from "@/components/brand/gym-mark";

export const metadata: Metadata = { title: "A few questions" };

/** The member's own intake: right after sign-up, and again from Me → Update my answers. */
export default async function WelcomePage({ searchParams }: { searchParams: Promise<{ update?: string }> }) {
  const ctx = await requireMember();
  const { update } = await searchParams;
  const current = await latestIntake(ctx, ctx.actor.memberId);
  if (current && !update) redirect("/me");
  const brand = (await brandById(ctx.gym.id))!;

  return (
    <div className="min-h-dvh bg-background">
      <ServiceWorker />
      <header className="flex items-center gap-3 px-4 py-3" style={{ background: brand.palette.vivid, color: brand.palette.onVivid }}>
        <GymMark mark={markProps(brand)} size={36} className="ring-white/25" />
        <div className="truncate font-bold tracking-tight">{brand.shortName}</div>
      </header>
      <div className="mx-auto flex max-w-md flex-col gap-4 px-4 py-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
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
        <div className="text-center"><PoweredBy /></div>
      </div>
    </div>
  );
}
