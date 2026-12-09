import Link from "next/link";
import { CheckCircle2, Circle } from "lucide-react";
import { Card } from "@/components/ui/card";
import { requireStaff } from "@/lib/auth/context";
import { DEFAULT_HOURS, readHours } from "@/lib/gym-setup/hours";
import { ProfileForm } from "./profile-form";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const ctx = await requireStaff("owner");
  const [gym, trainers, equipment, members] = await Promise.all([
    ctx.db.gym.findUniqueOrThrow({ where: { id: ctx.gym.id } }),
    ctx.db.staff.count({ where: { role: "trainer", active: true } }),
    ctx.db.gymEquipment.count(),
    ctx.db.member.count(),
  ]);
  const hours = readHours(gym.hours);
  const steps = [
    { done: Boolean(hours && gym.address), label: "Gym profile and hours", href: "/gym/settings" },
    { done: Boolean(gym.brandColor || gym.logoTone), label: "Logo and colour", href: "/gym/settings/brand" },
    { done: trainers > 0, label: trainers ? `${trainers} trainer${trainers === 1 ? "" : "s"} added` : "Add trainers", href: "/gym/trainers" },
    { done: equipment > 0, label: equipment ? `${equipment} equipment ${equipment === 1 ? "item" : "items"} ticked` : "Tick your equipment", href: "/gym/settings/equipment" },
    { done: members > 0, label: members ? `${members} members in the app` : "Import your member list", href: "/gym/settings/import" },
  ];
  const left = steps.filter((s) => !s.done).length;

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_280px] lg:items-start">
      <ProfileForm
        initial={{
          name: gym.name,
          address: gym.address ?? "",
          phone: gym.phone ? gym.phone.replace(/^\+91/, "") : "",
          latitude: gym.latitude?.toString() ?? "",
          longitude: gym.longitude?.toString() ?? "",
          hours: hours ?? DEFAULT_HOURS,
        }}
        hoursSet={Boolean(hours)}
      />
      <Card aria-label="Setup progress" className="lg:sticky lg:top-20">
        <div>
          <div className="font-semibold">Setup</div>
          <div className="text-sm text-muted-foreground">{left ? `${left} of ${steps.length} steps left` : "All done. You're ready for the first test."}</div>
        </div>
        <ul className="grid gap-2">
          {steps.map((s) => (
            <li key={s.label}>
              <Link href={s.href} className="flex items-center gap-2 text-sm hover:underline">
                {s.done ? <CheckCircle2 className="size-4 text-good" aria-label="Done" /> : <Circle className="size-4 text-muted-foreground" aria-label="To do" />}
                {s.label}
              </Link>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
