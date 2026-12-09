import { PageHeader } from "@/components/shell/app-shell";
import { Card } from "@/components/ui/card";
import { requireStaff } from "@/lib/auth/context";
import { setupProgress } from "@/lib/gym-setup/progress";
import { SetupRail } from "./setup-rail";

export const metadata = { title: "Set up your gym" };

export default async function SetupLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireStaff("owner");
  const p = await setupProgress(ctx);
  const total = p.steps.length - 1; // "Go live" isn't counted as a chore
  return (
    <>
      <PageHeader
        eyebrow={ctx.gym.name}
        title="Set up your gym"
        sub={p.left ? `${total - p.left} of ${total} done. Skip anything and come back later; it's all in Settings too.` : "Everything's in. Go live when you're ready."}
      />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[240px_minmax(0,1fr)] lg:items-start">
        <Card className="gap-0 p-0 max-lg:border-0 max-lg:bg-transparent max-lg:shadow-none lg:sticky lg:top-20 lg:p-2">
          <SetupRail steps={p.steps.map(({ id, title, done, summary }) => ({ id, title, done, summary }))} />
        </Card>
        <div className="min-w-0">{children}</div>
      </div>
    </>
  );
}
