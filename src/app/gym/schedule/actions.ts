"use server";
import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth/context";
import type { FormState } from "@/app/gym/members/actions";
import { DAYS, type Day } from "@/lib/gym-setup/hours";
import { showDate, dateOnly } from "@/lib/members/dates";
import type { StaffCtx } from "@/lib/memberships/service";
import { PtError, bookSessions, cancelSeries, cancelSession, markSession, saveTrainerHours } from "@/lib/pt/service";

const str = (form: FormData, key: string) => String(form.get(key) ?? "").trim();

async function run(fn: (ctx: StaffCtx) => Promise<FormState>): Promise<FormState> {
  const ctx = await requireStaff();
  try {
    const out = await fn(ctx);
    revalidatePath("/gym", "layout");
    return { ...out, n: Date.now() };
  } catch (e) {
    if (e instanceof PtError) return { error: e.message };
    throw e;
  }
}

const list = (days: string[]) => days.map((d) => showDate(dateOnly(d))).join(", ");

export async function bookAction(_: FormState, form: FormData): Promise<FormState> {
  return run(async (ctx) => {
    const weekdays = form.getAll("weekday").map(String).filter((d): d is Day => (DAYS as readonly string[]).includes(d));
    const r = await bookSessions(ctx, {
      memberId: str(form, "memberId"),
      day: str(form, "day"),
      time: str(form, "time"),
      repeat: form.get("repeat") ? { weekdays, weeks: Number(str(form, "weeks")) || 4 } : undefined,
      note: str(form, "note") || null,
    });
    const out = r.skipped.filter((x) => x.why === "no sessions left on the package");
    const clash = r.skipped.filter((x) => x.why !== "no sessions left on the package");
    const notes = [
      clash.length ? `Skipped ${clash.map((x) => `${showDate(dateOnly(x.day))} (${x.why})`).join("; ")}.` : "",
      out.length ? (r.booked.length ? "That uses up the package." : "No sessions left on the package to book.") : "",
    ].filter(Boolean).join(" ");
    if (!r.booked.length) return { error: `Nothing booked. ${notes}` };
    const n = r.booked.length;
    return { ok: `${n === 1 ? "Booked for" : `${n} sessions booked:`} ${list(r.booked)}. ${notes}`.trim() };
  });
}

export async function markAction(_: FormState, form: FormData): Promise<FormState> {
  return run(async (ctx) => {
    const to = str(form, "to");
    if (to !== "attended" && to !== "no_show" && to !== "booked") return { error: "Unknown action." };
    await markSession(ctx, str(form, "bookingId"), to);
    return { ok: "Saved." };
  });
}

export async function cancelAction(_: FormState, form: FormData): Promise<FormState> {
  return run(async (ctx) => {
    if (str(form, "series")) {
      const n = await cancelSeries(ctx, str(form, "bookingId"));
      return { ok: `${n} session${n === 1 ? "" : "s"} cancelled.` };
    }
    await cancelSession(ctx, str(form, "bookingId"), str(form, "reason") || null);
    return { ok: "Cancelled. No session used." };
  });
}

export async function hoursAction(_: FormState, form: FormData): Promise<FormState> {
  return run(async (ctx) => {
    let hours: unknown;
    try {
      hours = JSON.parse(str(form, "hours"));
    } catch {
      return { error: "Check the times." };
    }
    await saveTrainerHours(ctx, str(form, "trainerId"), { hours, sessionMins: Number(str(form, "sessionMins")) });
    return { ok: "Hours saved. Members book inside these." };
  });
}
