import { AppShell } from "@/components/shell/app-shell";
import { requireMember } from "@/lib/auth/context";
import { NAV } from "@/lib/nav";
import { ServiceWorker } from "@/components/member/service-worker";

export default async function MemberLayout({ children }: { children: React.ReactNode }) {
  const { actor, gym } = await requireMember();
  return (
    <AppShell variant="member" gymName={gym.name} userName={actor.name} roleLabel="Member" items={NAV.member}>
      <ServiceWorker />
      <div className="mx-auto max-w-md">{children}</div>
    </AppShell>
  );
}
