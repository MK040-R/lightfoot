import { ComingSoon } from "@/components/coming-soon";
import { PageHeader } from "@/components/shell/app-shell";
import { requireStaff } from "@/lib/auth/context";

export default async function GymHome() {
  const { actor, gym } = await requireStaff();
  return actor.role === "owner" ? (
    <>
      <PageHeader eyebrow={gym.name} title="Dashboard" />
      <ComingSoon wave={4} what="Trial conversion, PT sold, members at risk and renewals, on live data." />
    </>
  ) : (
    <>
      <PageHeader eyebrow={gym.name} title="My day" sub={`Hi ${actor.name.split(" ")[0]}.`} />
      <ComingSoon wave={3} what="Who is due a re-test, who is drifting away and today's sessions, in one list." />
    </>
  );
}
