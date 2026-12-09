"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/gym/sales", label: "Overview" },
  { href: "/gym/sales/payments", label: "Payments" },
  { href: "/gym/sales/plans", label: "Plans and prices" },
  { href: "/gym/sales/collect", label: "Collecting money" },
];

export function SalesTabs() {
  const path = usePathname();
  return (
    <nav aria-label="Sales sections" className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1">
      {TABS.map((t) => {
        const on = path === t.href;
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={on ? "page" : undefined}
            className={cn(
              "shrink-0 rounded-full border px-3.5 py-1.5 text-sm font-semibold whitespace-nowrap",
              on ? "border-brand bg-brand text-white" : "bg-card text-muted-foreground hover:bg-muted",
            )}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
