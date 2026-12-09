import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { PageHeader } from "@/components/shell/app-shell";
import { PlanEditor } from "@/components/plans/plan-editor";
import { requireStaff } from "@/lib/auth/context";
import { pickerOptions } from "@/lib/plans/content";
import { gymItemKeys, shareTargets } from "@/lib/plans/queries";

export const metadata = { title: "New plan" };

export default async function NewPlanPage() {
  const ctx = await requireStaff();
  const [keys, trainers] = await Promise.all([gymItemKeys(ctx), shareTargets(ctx)]);
  return (
    <>
      <Link href="/gym/plans" className="mb-2 inline-flex items-center gap-1 text-sm font-semibold text-muted-foreground hover:text-foreground"><ChevronLeft className="size-4" /> Plans</Link>
      <PageHeader title="New plan" sub={keys.length ? "Exercises are filtered to your gym's equipment." : "Your gym's equipment isn't set yet, so every exercise shows. The owner sets it in Settings."} />
      <PlanEditor
        options={pickerOptions(keys)}
        trainers={trainers.map((t) => ({ id: t.id, name: t.name }))}
        initial={{ id: null, name: "", goal: null, level: "beginner", notes: "", content: { days: [] }, sharing: "private", sharedWith: [] }}
      />
    </>
  );
}
