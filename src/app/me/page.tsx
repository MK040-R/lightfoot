import { ComingSoon } from "@/components/coming-soon";
import { PageHeader } from "@/components/shell/app-shell";
import { requireMember } from "@/lib/auth/context";

export default async function MemberHome() {
  const { actor, gym } = await requireMember();
  return (
    <>
      <PageHeader eyebrow={gym.name} title={`Hi ${actor.name.split(" ")[0]}`} />
      <ComingSoon wave={1} what="Your next session, check-in and latest result." />
    </>
  );
}
