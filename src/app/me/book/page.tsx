import { ComingSoon } from "@/components/coming-soon";
import { PageHeader } from "@/components/shell/app-shell";
import { requireMember } from "@/lib/auth/context";

export const metadata = { title: "Book" };

export default async function BookPage() {
  await requireMember();
  return (
    <>
      <PageHeader title="Book" />
      <ComingSoon wave={3} what="Book and cancel sessions with your trainer." />
    </>
  );
}
