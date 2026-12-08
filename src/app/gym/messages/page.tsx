import { ComingSoon } from "@/components/coming-soon";
import { PageHeader } from "@/components/shell/app-shell";
import { requireStaff } from "@/lib/auth/context";

export const metadata = { title: "Messages" };

export default async function MessagesPage() {
  await requireStaff();
  return (
    <>
      <PageHeader title="Messages" />
      <ComingSoon wave={4} what="The gym's WhatsApp inbox, templates and campaigns." />
    </>
  );
}
