import { ComingSoon } from "@/components/coming-soon";
import { PageHeader } from "@/components/shell/app-shell";
import { requireMember } from "@/lib/auth/context";

export const metadata = { title: "Plan" };

export default async function PlanPage() {
  await requireMember();
  return (
    <>
      <PageHeader title="Plan" />
      <ComingSoon wave={3} what="Today's workout from your test results, gym or home version." />
    </>
  );
}
