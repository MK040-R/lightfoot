import Link from "next/link";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/shell/app-shell";
import { ICONS } from "@/components/shell/icons";
import { requireStaff } from "@/lib/auth/context";
import { NAV } from "@/lib/nav";

export const metadata = { title: "More" };

export default async function MorePage() {
  const { actor } = await requireStaff();
  return (
    <>
      <PageHeader title="More" />
      <Card className="gap-0 p-0">
        <ul className="divide-y">
          {NAV[actor.role].map((i) => {
            const Icon = ICONS[i.icon];
            return (
              <li key={i.href}>
                <Link href={i.href} className="flex items-center gap-3 px-4 py-3 font-medium hover:bg-muted">
                  <Icon className="size-4 text-muted-foreground" aria-hidden />
                  {i.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </Card>
    </>
  );
}
