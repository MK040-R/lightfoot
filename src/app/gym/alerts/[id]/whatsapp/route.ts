import { NextResponse, type NextRequest } from "next/server";
import { requireStaff } from "@/lib/auth/context";
import { AlertActionError, oneTapWhatsApp } from "@/lib/alerts/service";

/**
 * One-tap WhatsApp from an alert. A plain link (not a button that waits for a server reply),
 * because phones block WhatsApp opening after an async step. Logs the send, then redirects to
 * wa.me with the message filled in.
 */
export const dynamic = "force-dynamic";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireStaff();
  const { id } = await params;
  try {
    const url = await oneTapWhatsApp(ctx, id, ctx.gym.name);
    return NextResponse.redirect(url, 303);
  } catch (e) {
    if (e instanceof AlertActionError) return new NextResponse(e.message, { status: 404 });
    throw e;
  }
}
