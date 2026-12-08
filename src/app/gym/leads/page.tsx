import { ComingSoon } from "@/components/coming-soon";
import { PageHeader } from "@/components/shell/app-shell";
import { requireStaff } from "@/lib/auth/context";

export const metadata = { title: "Leads" };

export default async function LeadsPage() {
  await requireStaff("owner");
  return (
    <>
      <PageHeader title="Leads" />
      <ComingSoon wave={1} what="Add a lead in under 20 seconds, follow-ups on day 1, 3 and 7, funnel by source." />
    </>
  );
}
