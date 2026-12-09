import type { Role } from "@/lib/access";

/** Navigation per role (docs/IMPLEMENTATION_PLAN.md §5). Icons are lucide names, mapped in the shell. */
export type NavItem = { href: string; label: string; icon: string; wave: number };

export const NAV: Record<Role, NavItem[]> = {
  owner: [
    { href: "/gym", label: "Dashboard", icon: "LayoutDashboard", wave: 4 },
    { href: "/gym/alerts", label: "Alerts", icon: "Bell", wave: 4 },
    { href: "/gym/leads", label: "Leads", icon: "UserPlus", wave: 1 },
    { href: "/gym/members", label: "Members", icon: "Users", wave: 1 },
    { href: "/gym/schedule", label: "Schedule", icon: "CalendarDays", wave: 3 },
    { href: "/gym/sales", label: "Sales", icon: "IndianRupee", wave: 2 },
    { href: "/gym/tests", label: "Tests", icon: "ClipboardCheck", wave: 2 },
    { href: "/gym/plans", label: "Plans", icon: "ListChecks", wave: 3 },
    { href: "/gym/trainers", label: "Trainers", icon: "Dumbbell", wave: 1 },
    { href: "/gym/messages", label: "Messages", icon: "MessageCircle", wave: 4 },
    { href: "/gym/settings", label: "Settings", icon: "Settings", wave: 1 },
  ],
  trainer: [
    { href: "/gym", label: "My day", icon: "Sun", wave: 3 },
    { href: "/gym/members", label: "My members", icon: "Users", wave: 1 },
    { href: "/gym/schedule", label: "Schedule", icon: "CalendarDays", wave: 3 },
    { href: "/gym/plans", label: "Plans", icon: "ListChecks", wave: 3 },
    { href: "/gym/tests", label: "Tests", icon: "ClipboardCheck", wave: 2 },
    { href: "/gym/messages", label: "Messages", icon: "MessageCircle", wave: 4 },
  ],
  member: [
    { href: "/me", label: "Home", icon: "Home", wave: 1 },
    { href: "/me/plan", label: "Plan", icon: "ListChecks", wave: 3 },
    { href: "/me/book", label: "Book", icon: "CalendarPlus", wave: 3 },
    { href: "/me/progress", label: "Progress", icon: "LineChart", wave: 3 },
    { href: "/me/profile", label: "Me", icon: "User", wave: 1 },
  ],
};

/** Owner phone bottom bar: Home, Members, +, Schedule, More. */
export const OWNER_BOTTOM = ["/gym", "/gym/members", "+", "/gym/schedule", "more"] as const;

export function activeHref(items: NavItem[], path: string): string | undefined {
  return items
    .filter((i) => path === i.href || path.startsWith(i.href + "/"))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
}
