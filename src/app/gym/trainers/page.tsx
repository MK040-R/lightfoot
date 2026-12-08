import { ComingSoon } from "@/components/coming-soon";
import { PageHeader } from "@/components/shell/app-shell";
import { requireStaff } from "@/lib/auth/context";

export const metadata = { title: "Trainers" };

export default async function TrainersPage() {
  await requireStaff("owner");
  return (
    <>
      <PageHeader title="Trainers" />
      <ComingSoon wave={1} what="Add trainers, their profiles and PT prices." />
    </>
  );
}
