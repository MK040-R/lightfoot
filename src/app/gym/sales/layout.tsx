import { PageHeader } from "@/components/shell/app-shell";
import { SalesTabs } from "@/components/sales/sales-tabs";
import { requireStaff } from "@/lib/auth/context";

export default async function SalesLayout({ children }: { children: React.ReactNode }) {
  await requireStaff("owner");
  return (
    <>
      <PageHeader title="Sales" />
      <SalesTabs />
      {children}
    </>
  );
}
