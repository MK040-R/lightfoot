import { AppShell } from "@/components/shell/app-shell";
import { requireMember } from "@/lib/auth/context";
import { NAV } from "@/lib/nav";
import { brandById } from "@/lib/brand";
import { ServiceWorker } from "@/components/member/service-worker";

export default async function MemberLayout({ children }: { children: React.ReactNode }) {
  const { actor, gym } = await requireMember();
  const brand = (await brandById(gym.id))!;
  return (
    <AppShell variant="member" brand={brand} userName={actor.name} roleLabel="Member" items={NAV.member}>
      <ServiceWorker />
      <div className="mx-auto max-w-md">{children}</div>
    </AppShell>
  );
}
