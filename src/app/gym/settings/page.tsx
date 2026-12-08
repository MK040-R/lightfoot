import { ComingSoon } from "@/components/coming-soon";
import { PageHeader } from "@/components/shell/app-shell";
import { requireStaff } from "@/lib/auth/context";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  await requireStaff("owner");
  return (
    <>
      <PageHeader title="Settings" />
      <ComingSoon wave={1} what="Gym profile, hours, location, equipment and member import." />
    </>
  );
}
