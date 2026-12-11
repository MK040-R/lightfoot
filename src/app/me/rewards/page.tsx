import Link from "next/link";
import { ChevronLeft, Gift } from "lucide-react";
import { PageHeader } from "@/components/shell/app-shell";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { CancelMyRequest, RedeemButton } from "@/components/rewards/forms";
import { requireMember } from "@/lib/auth/context";
import { listRewards, myRequests, pointsBalance, pointsToGo } from "@/lib/rewards/service";

export const metadata = { title: "Rewards" };

const STATUS = { requested: "Collect at the desk", given: "Collected", cancelled: "Cancelled" } as Record<string, string>;
const when = (d: Date) => d.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

export default async function MyRewards() {
  const ctx = await requireMember();
  const [balance, rewards, mine] = await Promise.all([pointsBalance(ctx, ctx.actor.memberId), listRewards(ctx, true), myRequests(ctx)]);
  const waiting = mine.filter((r) => r.status === "requested");
  return (
    <>
      <p className="mb-2"><Link href="/me" className="inline-flex items-center gap-1 text-sm font-semibold text-accent-blue"><ChevronLeft className="size-4" /> Home</Link></p>
      <PageHeader eyebrow={ctx.gym.name} title="Rewards" />
      <div className="flex flex-col gap-3">
        <Card className="flex-row items-center gap-3">
          <Gift className="size-8 text-brand" aria-hidden />
          <div>
            <div className="text-3xl font-semibold tabular-nums">{balance}</div>
            <div className="text-sm text-muted-foreground">points. You get 1 for every day you check in.</div>
          </div>
        </Card>

        {waiting.length > 0 && (
          <Card className="gap-2 border-brand/40">
            <div className="font-semibold">Ready to collect</div>
            <p className="text-sm text-muted-foreground">Show this at the front desk.</p>
            <ul className="divide-y">
              {waiting.map((r) => (
                <li key={r.id} className="flex items-center gap-3 py-2">
                  <div className="min-w-0 flex-1"><div className="font-semibold">{r.reward.name}</div><div className="text-xs text-muted-foreground">{r.points} points · {when(r.at)}</div></div>
                  <CancelMyRequest id={r.id} />
                </li>
              ))}
            </ul>
          </Card>
        )}

        <Card className="gap-0 p-0">
          <ul className="divide-y" aria-label="Rewards">
            {rewards.map((r) => {
              const togo = pointsToGo(balance, r.cost);
              const out = r.stock === 0;
              return (
                <li key={r.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold">{r.name}</div>
                    <div className="text-xs text-muted-foreground">{r.cost} points{r.description ? ` · ${r.description}` : ""}</div>
                  </div>
                  {out ? <Badge variant="outline">Run out</Badge> : togo ? <span className="text-xs text-muted-foreground">{togo} to go</span> : <RedeemButton id={r.id} label="Get it" />}
                </li>
              );
            })}
            {rewards.length === 0 && <li className="px-4 py-6 text-sm text-muted-foreground">Your gym hasn&apos;t added rewards yet. Keep checking in; your points are saved.</li>}
          </ul>
        </Card>

        {mine.some((r) => r.status !== "requested") && (
          <details className="px-1 text-sm">
            <summary className="cursor-pointer text-muted-foreground">Earlier</summary>
            <ul className="mt-2 grid gap-1">
              {mine.filter((r) => r.status !== "requested").map((r) => <li key={r.id}>{r.reward.name} · {when(r.at)} · {STATUS[r.status]}</li>)}
            </ul>
          </details>
        )}
      </div>
    </>
  );
}
