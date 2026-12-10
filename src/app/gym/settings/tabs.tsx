"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/gym/settings", label: "Gym profile" },
  { href: "/gym/settings/brand", label: "Brand" },
  { href: "/gym/settings/equipment", label: "Equipment" },
  { href: "/gym/settings/import", label: "Import members" },
  { href: "/gym/settings/rewards", label: "Rewards" },
  { href: "/gym/settings/whatsapp", label: "WhatsApp" },
];

export function SettingsTabs() {
  const path = usePathname();
  return (
    <nav aria-label="Settings sections" className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1">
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
