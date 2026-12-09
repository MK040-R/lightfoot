import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db/client";
import { forGym } from "@/lib/db/scoped";
import { indiaDay } from "@/lib/members/dates";
import { refreshMemberships } from "@/lib/memberships/service";

/**
 * Daily at 01:45 India time (vercel.json): memberships past their end become ended, members
 * follow (freeze starts → paused, freeze over → active, nothing current → lapsed).
 * Vercel Cron sends "Authorization: Bearer $CRON_SECRET". Safe to run twice.
 */
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorised" }, { status: 401 });
  }
  const today = indiaDay(new Date());
  const gyms = await prisma.gym.findMany({ select: { id: true } });
  let ended = 0;
  let changed = 0;
  for (const g of gyms) {
    const r = await refreshMemberships(forGym(prisma, g.id), g.id, today);
    ended += r.ended;
    changed += r.statusChanges.length;
  }
  return NextResponse.json({ today, gyms: gyms.length, ended, statusChanges: changed });
}
