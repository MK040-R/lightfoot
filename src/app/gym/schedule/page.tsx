import { ComingSoon } from "@/components/coming-soon";
import { PageHeader } from "@/components/shell/app-shell";
import { requireStaff } from "@/lib/auth/context";

export const metadata = { title: "Schedule" };

export default async function SchedulePage() {
  await requireStaff();
  return (
    <>
      <PageHeader title="Schedule" />
      <ComingSoon wave={3} what="Trainer slots, PT bookings and test appointments." />
    </>
  );
}
