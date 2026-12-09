import Link from "next/link";
import { CheckCircle2, Circle } from "lucide-react";
import { Card } from "@/components/ui/card";
import { requireStaff } from "@/lib/auth/context";
import { setupProgress } from "@/lib/gym-setup/progress";
import { DEFAULT_HOURS, readHours } from "@/lib/gym-setup/hours";
import { ProfileForm } from "./profile-form";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const ctx = await requireStaff("owner");
  const [gym, setup] = await Promise.all([ctx.db.gym.findUniqueOrThrow({ where: { id: ctx.gym.id } }), setupProgress(ctx)]);
  const hours = readHours(gym.hours);
  const steps = setup.steps.filter((s) => s.id !== "live").map((s) => ({ done: s.done, label: `${s.title}: ${s.summary}`, href: `/gym/setup/${s.id}` }));
  const left = setup.left;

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
        <Link href="/gym/setup" className="text-sm font-semibold text-accent-blue">Open the setup guide</Link>
      </Card>
    </div>
  );
}
