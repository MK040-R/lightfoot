import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/shell/app-shell";
import { requireStaff } from "@/lib/auth/context";
import { listTrainers } from "@/lib/gym-setup/trainers";
import { AddTrainer } from "./add-trainer";

export const metadata = { title: "Trainers" };

const rupees = (paise: number) => `₹${(paise / 100).toLocaleString("en-IN")}`;

export default async function TrainersPage() {
  const ctx = await requireStaff("owner");
  const trainers = await listTrainers(ctx);
  const active = trainers.filter((t) => t.active);
  return (
    <>
      <PageHeader title="Trainers" sub={`${active.length} active${trainers.length > active.length ? `, ${trainers.length - active.length} turned off` : ""}`} />
      <div className="grid gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <AddTrainer gymName={ctx.gym.name} startOpen={trainers.length === 0} />
          <Link href="/gym/setup/trainers" className="text-sm font-semibold text-accent-blue">Add several at once</Link>
        </div>
        <Card className="gap-0 p-0">
          <ul className="divide-y" aria-label="Trainers">
            {trainers.map((t) => (
              <li key={t.id}>
                <Link href={`/gym/trainers/${t.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-muted">
                  <div className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-soft text-sm font-bold text-brand" aria-hidden>
                    {t.name.split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("")}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 font-semibold">
                      {t.name}
                      {!t.active && <Badge variant="outline">Turned off</Badge>}
                    </div>
                    <div className="truncate text-xs text-muted-foreground">
                      {t._count.members} member{t._count.members === 1 ? "" : "s"}
                      {t.ptPricePaise !== null ? ` · PT ${rupees(t.ptPricePaise)}` : ""}
                      {t.specialities.length ? ` · ${t.specialities.join(", ")}` : ""}
                      {` · ${t.user.email ?? ""}`}
                    </div>
                  </div>
                  <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
                </Link>
              </li>
            ))}
            {trainers.length === 0 && <li className="px-4 py-6 text-sm text-muted-foreground">No trainers yet. Add your first one above.</li>}
          </ul>
        </Card>
      </div>
    </>
  );
}
