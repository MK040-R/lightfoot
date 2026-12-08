"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { activeHref, type NavItem } from "@/lib/nav";
import { cn } from "@/lib/utils";
import { ICONS } from "./icons";

export function SidebarLinks({ items }: { items: NavItem[] }) {
  const on = activeHref(items, usePathname() ?? "/");
  return (
    <nav aria-label="Main" className="flex flex-col gap-0.5">
      {items.map((i) => {
        const Icon = ICONS[i.icon];
        return (
          <Link
            key={i.href}
            href={i.href}
            aria-current={on === i.href ? "page" : undefined}
            className={cn(
              "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-sidebar-foreground hover:bg-sidebar-accent hover:text-white",
              on === i.href && "bg-sidebar-accent text-white",
            )}
          >
            <Icon className="size-4" aria-hidden />
            {i.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function BottomBar({ items, always = false }: { items: NavItem[]; always?: boolean }) {
  const on = activeHref(items, usePathname() ?? "/");
  return (
    <nav
      aria-label="Main"
      className={cn(
        "sticky bottom-0 z-10 grid border-t bg-card px-1 pt-1.5 pb-[calc(6px+env(safe-area-inset-bottom,0px))]",
        !always && "lg:hidden",
      )}
      style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
    >
      {items.map((i) => {
        const Icon = ICONS[i.icon];
        return (
          <Link
            key={i.href}
            href={i.href}
            aria-current={on === i.href ? "page" : undefined}
            className={cn(
              "flex flex-col items-center gap-0.5 py-1 text-[11px] font-semibold text-muted-foreground",
              on === i.href && "text-brand",
            )}
          >
            <Icon className="size-5" aria-hidden />
            {i.label}
          </Link>
        );
      })}
    </nav>
  );
}
