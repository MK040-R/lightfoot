import { Badge } from "@/components/ui/badge";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ActionButton } from "@/components/members/action-form";
import { RewardForm, StarterRewards } from "@/components/rewards/forms";
import { WaitingRewards } from "@/components/rewards/waiting";
import { requireStaff } from "@/lib/auth/context";
import { listRewards, waitingRequests } from "@/lib/rewards/service";
import { setRewardActiveAction } from "@/app/gym/settings/rewards/actions";


/** The owner's reward list, the starter ideas and the desk queue. Used in Settings and the setup guide. */

export async function RewardsManager() {
  const ctx = await requireStaff("owner");
  const [rewards, waiting] = await Promise.all([listRewards(ctx), waitingRequests(ctx)]);
  return (
    <div className="grid gap-4">
      <WaitingRewards rows={waiting} />
      {rewards.length === 0 && <StarterRewards />}
      <Card className="gap-3">
        <CardHeader>
          <CardTitle>Rewards</CardTitle>
          <CardDescription>What members can swap their check-in points for. Points come off when they ask; you or a trainer hand it over at the desk.</CardDescription>
        </CardHeader>
        <ul className="divide-y">
          {rewards.map((r) => (
            <li key={r.id} className="grid gap-2 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold">{r.name}</span>
                {!r.active && <Badge variant="outline">Off</Badge>}
                <span className="text-sm text-muted-foreground">{r.cost} points{r.stock !== null ? ` · ${r.stock} left` : ""}</span>
                <span className="ml-auto">
                  <ActionButton action={setRewardActiveAction} fields={{ id: r.id, active: r.active ? "0" : "1" }} variant="ghost">{r.active ? "Turn off" : "Turn on"}</ActionButton>
                </span>
              </div>
              <details><summary className="cursor-pointer text-sm font-semibold text-accent-blue">Edit</summary><div className="mt-2"><RewardForm reward={r} /></div></details>
            </li>
          ))}
          {rewards.length === 0 && <li className="py-2 text-sm text-muted-foreground">No rewards yet.</li>}
        </ul>
        <div className="grid gap-3 rounded-xl bg-muted/50 p-3">
          <div className="font-semibold">Add a reward</div>
          <RewardForm />
        </div>
      </Card>
    </div>
  );
}

