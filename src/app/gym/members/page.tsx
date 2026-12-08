import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/shell/app-shell";
import { requireStaff } from "@/lib/auth/context";
import { listMembers } from "@/lib/data/members";

export const metadata = { title: "Members" };

const STATUS_VARIANT = { active: "good", trial: "default", enquiry: "outline", at_risk: "warn", lapsed: "bad" } as const;

export default async function MembersPage() {
  const ctx = await requireStaff();
  const members = await listMembers(ctx);
  return (
    <>
      <PageHeader title={ctx.actor.role === "owner" ? "Members" : "My members"} sub={`${members.length} ${members.length === 1 ? "member" : "members"}`} />
      <Card className="gap-0 p-0">
        <ul className="divide-y" aria-label="Members">
          {members.map((m) => (
            <li key={m.id} className="flex items-center gap-3 px-4 py-3">
              <div className="flex-1">
                <div className="font-semibold">{m.name}</div>
                <div className="text-xs text-muted-foreground">
                  {m.trainer ? `Trainer: ${m.trainer.name}` : "No trainer yet"}
                  {m.track ? ` · ${m.track === "pt" ? "PT" : "Plan"} track` : ""}
                </div>
              </div>
              <Badge variant={STATUS_VARIANT[m.status as keyof typeof STATUS_VARIANT] ?? "outline"}>{m.status.replace("_", " ")}</Badge>
            </li>
          ))}
          {members.length === 0 && <li className="px-4 py-6 text-sm text-muted-foreground">No members yet.</li>}
        </ul>
      </Card>
    </>
  );
}
