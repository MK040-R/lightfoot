import { AppShell } from "@/components/shell/app-shell";
import { requireStaff } from "@/lib/auth/context";
import { NAV } from "@/lib/nav";
import { brandById } from "@/lib/brand";

export default async function GymLayout({ children }: { children: React.ReactNode }) {
  const { actor, gym } = await requireStaff();
  const brand = (await brandById(gym.id))!;
  const items = NAV[actor.role];
  const bottom =
    actor.role === "owner"
      ? [...items.filter((i) => ["/gym", "/gym/members", "/gym/schedule", "/gym/tests"].includes(i.href)), { href: "/gym/more", label: "More", icon: "Settings", wave: 0 }]
      : [...items.filter((i) => ["/gym", "/gym/members", "/gym/schedule", "/gym/plans"].includes(i.href)), { href: "/gym/more", label: "More", icon: "Settings", wave: 0 }];
  return (
    <AppShell variant="staff" brand={brand} userName={actor.name} roleLabel={actor.role === "owner" ? "Owner" : "Trainer"} items={items} bottomItems={bottom}>
      {children}
    </AppShell>
  );
}
