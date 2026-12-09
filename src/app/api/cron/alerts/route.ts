import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { syncAllGyms } from "@/lib/alerts/sync";

/**
 * Nightly alert rules for every gym (vercel.json crons, 02:00 India time). Vercel Cron sends
 * "Authorization: Bearer <CRON_SECRET>". Without CRON_SECRET set, the route refuses everything;
 * screens still re-run the rules themselves when they're more than 15 minutes old.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function authorised(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const got = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  return got.length === want.length && timingSafeEqual(got, want);
}

export async function GET(req: NextRequest) {
  if (!authorised(req)) return NextResponse.json({ error: "unauthorised" }, { status: 401 });
  const result = await syncAllGyms();
  return NextResponse.json({ ok: true, gyms: Object.keys(result).length });
}
