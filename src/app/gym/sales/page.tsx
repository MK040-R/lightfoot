import { ComingSoon } from "@/components/coming-soon";
import { PageHeader } from "@/components/shell/app-shell";
import { requireStaff } from "@/lib/auth/context";

export const metadata = { title: "Sales" };

export default async function SalesPage() {
  await requireStaff("owner");
  return (
    <>
      <PageHeader title="Sales" />
      <ComingSoon wave={2} what="Membership plans, PT packages and payments recorded by the owner." />
    </>
  );
}
