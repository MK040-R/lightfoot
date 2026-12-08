import { ComingSoon } from "@/components/coming-soon";
import { PageHeader } from "@/components/shell/app-shell";
import { requireStaff } from "@/lib/auth/context";

export const metadata = { title: "Tests" };

export default async function TestsPage() {
  await requireStaff();
  return (
    <>
      <PageHeader title="Tests" />
      <ComingSoon wave={2} what="Start a movement test through the engine, see results and reports." />
    </>
  );
}
