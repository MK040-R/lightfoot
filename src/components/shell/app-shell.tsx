import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { NavItem } from "@/lib/nav";
import { signOut } from "@/app/(auth)/login/actions";
import { BottomBar, SidebarLinks } from "./nav-links";
import { GymMark, PoweredBy, markProps } from "@/components/brand/gym-mark";
import type { Brand } from "@/lib/brand";

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");
}

/**
 * The gym's brand is the hero; Lightfoot sits underneath ("Powered by Lightfoot").
 * Staff (owner, trainer): sidebar in a dark shade of the gym's colour on laptop, bottom bar on phone.
 * Member: phone-first, a header band in the gym's colour, bottom bar always.
 */
export function AppShell({
  variant, brand, userName, roleLabel, items, bottomItems, children,
}: {
  variant: "staff" | "member";
  brand: Brand;
  userName: string;
  roleLabel: string;
  items: NavItem[];
  bottomItems?: NavItem[];
  children: React.ReactNode;
}) {
  const bottom = bottomItems ?? items;
  const mark = markProps(brand);
  const member = variant === "member";
  return (
    <div className="flex min-h-dvh">
      {!member && (
        <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col gap-6 bg-sidebar p-4 lg:flex">
          <div className="flex items-center gap-3 px-1 pt-1">
            <GymMark mark={mark} size={40} className="ring-white/10" />
            <div className="min-w-0">
              <div className="truncate text-[15px] leading-tight font-bold tracking-tight text-white" title={brand.name}>{brand.shortName}</div>
              <div className="text-xs text-sidebar-foreground">{roleLabel}</div>
            </div>
          </div>
          <SidebarLinks items={items} />
          <div className="mt-auto px-2"><PoweredBy onDark /></div>
        </aside>
      )}
      <div className="flex min-h-dvh flex-1 flex-col">
        <header
          className={member ? "sticky top-0 z-10 flex items-center gap-3 px-4 py-3" : "sticky top-0 z-10 flex items-center gap-3 border-b bg-card px-4 py-2.5"}
          style={member ? { background: brand.palette.vivid, color: brand.palette.onVivid } : undefined}
        >
          <div className={member ? "flex min-w-0 items-center gap-2.5" : "flex min-w-0 items-center gap-2.5 lg:hidden"}>
            <GymMark mark={mark} size={member ? 36 : 32} className={member ? "ring-white/25" : undefined} />
            <div className="truncate font-bold leading-tight tracking-tight" title={brand.name}>{brand.shortName}</div>
          </div>
          <div className="flex-1" />
          <div className="text-right text-xs leading-tight">
            <div className="font-semibold">{userName}</div>
            <div className={member ? "opacity-75" : "text-muted-foreground"}>{roleLabel}</div>
          </div>
          <div
            className={member ? "grid size-9 place-items-center rounded-full bg-white/20 text-[13px] font-bold" : "grid size-9 place-items-center rounded-full bg-brand text-[13px] font-bold text-white"}
            aria-hidden
          >
            {initials(userName)}
          </div>
          <form action={signOut}>
            <Button variant="ghost" size="icon" type="submit" aria-label="Sign out" className={member ? "hover:bg-white/15" : undefined}>
              <LogOut />
            </Button>
          </form>
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-4 pb-6">
          {children}
          <div className={member ? "mt-8 text-center" : "mt-8 text-center lg:hidden"}><PoweredBy /></div>
        </main>
        <BottomBar items={bottom} always={member} />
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
