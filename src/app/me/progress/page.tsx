import { ComingSoon } from "@/components/coming-soon";
import { PageHeader } from "@/components/shell/app-shell";
import { requireMember } from "@/lib/auth/context";

export const metadata = { title: "Progress" };

export default async function ProgressPage() {
  await requireMember();
  return (
    <>
      <PageHeader title="Progress" />
      <ComingSoon wave={3} what="Your test results over time, before and after." />
    </>
  );
}
