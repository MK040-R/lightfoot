import Link from "next/link";
import { CalendarPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { can } from "@/lib/access";
import { indiaDay } from "@/lib/members/dates";
import type { StaffCtx } from "@/lib/memberships/service";
import { memberSessions } from "@/lib/pt/queries";
import { currentPackage } from "@/lib/pt/service";
import { SessionList } from "./session-list";

/** PT sessions on a member's profile: the last two weeks and what's booked, with a Book button. */
export async function MemberSessionsCard({ ctx, memberId, now }: { ctx: StaffCtx; memberId: string; now: Date }) {
  const [rows, pkg] = await Promise.all([memberSessions(ctx, memberId, now), currentPackage(ctx.db, memberId, indiaDay(now))]);
  if (!rows.length && !pkg) return null;
  const upcoming = rows.filter((r) => r.status === "booked" && r.endsAt >= now).length;
  return (
    <Card className="gap-0 p-0">
      <CardHeader className="flex flex-row items-start justify-between gap-3 p-4 pb-2">
        <div>
          <CardTitle>PT sessions</CardTitle>
          <CardDescription>{pkg ? `${(pkg.sessionsTotal ?? 0) - pkg.sessionsUsed} of ${pkg.sessionsTotal} left on ${pkg.package?.name ?? "PT"}. ${upcoming} booked ahead.` : "No PT sessions left."}</CardDescription>
        </div>
        {pkg && can(ctx.actor, "pt.markSession") && (
          <Button asChild size="sm" variant="outline"><Link href={`/gym/schedule?book=${memberId}#book`}><CalendarPlus /> Book</Link></Button>
        )}
      </CardHeader>
      <SessionList rows={rows} now={now} empty="Nothing booked in the last two weeks or ahead." />
    </Card>
  );
}
