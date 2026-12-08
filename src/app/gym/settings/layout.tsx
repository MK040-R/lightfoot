import { PageHeader } from "@/components/shell/app-shell";
import { requireStaff } from "@/lib/auth/context";
import { SettingsTabs } from "./tabs";

export default async function SettingsLayout({ children }: { children: React.ReactNode }) {
  await requireStaff("owner");
  return (
    <>
      <PageHeader title="Settings" />
      <SettingsTabs />
      {children}
    </>
  );
}
