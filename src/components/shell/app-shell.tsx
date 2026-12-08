import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { NavItem } from "@/lib/nav";
import { signOut } from "@/app/(auth)/login/actions";
import { BottomBar, SidebarLinks } from "./nav-links";

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");
}

/**
 * Staff (owner, trainer): navy sidebar on laptop, bottom bar on phone.
 * Member: phone-first, bottom bar always.
 */
export function AppShell({
  variant, gymName, userName, roleLabel, items, bottomItems, children,
}: {
  variant: "staff" | "member";
  gymName: string;
  userName: string;
  roleLabel: string;
  items: NavItem[];
  bottomItems?: NavItem[];
  children: React.ReactNode;
}) {
  const bottom = bottomItems ?? items;
  return (
    <div className="flex min-h-dvh">
      {variant === "staff" && (
        <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col gap-6 bg-sidebar p-4 lg:flex">
          <div className="px-2 pt-1">
            <div className="text-lg font-bold tracking-tight text-white">Lightfoot</div>
            <div className="text-xs text-sidebar-foreground">{gymName}</div>
          </div>
          <SidebarLinks items={items} />
        </aside>
      )}
      <div className="flex min-h-dvh flex-1 flex-col">
        <header className="sticky top-0 z-10 flex items-center gap-3 border-b bg-card px-4 py-2.5">
          <div className={variant === "staff" ? "lg:hidden" : ""}>
            <div className="font-bold leading-tight">{gymName}</div>
            <div className="text-xs text-muted-foreground">Lightfoot</div>
          </div>
          <div className="flex-1" />
          <div className="text-right text-xs leading-tight">
            <div className="font-semibold">{userName}</div>
            <div className="text-muted-foreground">{roleLabel}</div>
          </div>
          <div className="grid size-9 place-items-center rounded-full bg-brand text-[13px] font-bold text-white" aria-hidden>
            {initials(userName)}
          </div>
          <form action={signOut}>
            <Button variant="ghost" size="icon" type="submit" aria-label="Sign out">
              <LogOut />
            </Button>
          </form>
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-4 pb-6">{children}</main>
        <BottomBar items={bottom} always={variant === "member"} />
      </div>
    </div>
  );
}

export function PageHeader({ eyebrow, title, sub, actions }: { eyebrow?: string; title: string; sub?: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        {eyebrow && <p className="text-xs font-bold text-brand">{eyebrow}</p>}
        <h1 className="mt-0.5 text-2xl leading-tight font-semibold tracking-tight">{title}</h1>
        {sub && <p className="mt-1 text-sm text-muted-foreground">{sub}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}
