import Link from "next/link";
import { Gift } from "lucide-react";
import { Card } from "@/components/ui/card";
import { HandOverButtons } from "./forms";

type Row = { id: string; at: Date; points: number; reward: { name: string }; member: { id: string; name: string } };

const when = (d: Date) => d.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

/** Rewards members asked for, waiting at the desk. Hidden when there are none. */
export function WaitingRewards({ rows }: { rows: Row[] }) {
  if (!rows.length) return null;
  return (
    <Card className="gap-2" aria-label="Rewards to hand over">
      <div className="flex items-center gap-2 font-semibold"><Gift className="size-4 text-brand" aria-hidden /> Rewards to hand over ({rows.length})</div>
      <ul className="divide-y">
        {rows.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5">
            <div className="min-w-0 flex-1">
              <Link href={`/gym/members/${r.member.id}`} className="font-semibold hover:underline">{r.member.name}</Link>
              <div className="text-xs text-muted-foreground">{r.reward.name} · {r.points} points · asked {when(r.at)}</div>
            </div>
            <HandOverButtons id={r.id} />
          </li>
        ))}
      </ul>
    </Card>
  );
}
