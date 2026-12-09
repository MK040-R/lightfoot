import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { StepState } from "@/lib/gym-setup/steps";
import { hideSetupCardAction } from "./actions";

/** Dashboard nudge until the owner finishes (or hides) the setup guide. */
export function SetupCard({ steps }: { steps: StepState[] }) {
  const chores = steps.filter((s) => s.id !== "live");
  const done = chores.filter((s) => s.done).length;
  const next = chores.find((s) => !s.done) ?? steps.find((s) => s.id === "live")!;
  return (
    <Card className="mb-4 gap-3 border-brand/40" aria-label="Finish setting up">
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="font-semibold">Finish setting up</div>
          <p className="text-sm text-muted-foreground">{done} of {chores.length} done. Next: <b className="text-foreground">{next.title}</b>. {next.why}</p>
        </div>
        <div className="flex gap-2">
          <form action={hideSetupCardAction}><Button type="submit" variant="ghost" size="sm">Hide</Button></form>
          <Button asChild size="sm"><Link href={`/gym/setup/${next.id}`}>Continue <ArrowRight /></Link></Button>
        </div>
      </div>
      <div className="flex gap-1" aria-hidden>
        {chores.map((s) => <span key={s.id} className={`h-1.5 flex-1 rounded-full ${s.done ? "bg-good" : "bg-muted"}`} />)}
      </div>
    </Card>
  );
}
