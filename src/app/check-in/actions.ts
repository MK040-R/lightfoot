"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireMember } from "@/lib/auth/context";
import { memberAtGym } from "@/lib/attendance/context";
import { AttendanceError, selfCheckIn } from "@/lib/attendance/service";
import { findGymBySlug } from "@/lib/join";
import { prisma } from "@/lib/db/client";

export type CheckInState = { ok?: boolean; already?: boolean; points?: number; error?: string };

const readingSchema = z.object({ latitude: z.number(), longitude: z.number(), accuracy: z.number().nonnegative() });

/** Member checks in. From the gym's QR page the gym comes from the QR; from Home, the current gym. */
export async function checkInAction(input: { gymSlug?: string; latitude: number; longitude: number; accuracy: number }): Promise<CheckInState> {
  const reading = readingSchema.safeParse(input);
  if (!reading.success) return { error: "Couldn't read your location. Try again." };
  let ctx;
  if (input.gymSlug) {
    const gym = await findGymBySlug(prisma, input.gymSlug);
    ctx = gym ? await memberAtGym(gym.id) : null;
    if (!ctx) return { error: "Sign in with the phone number you joined this gym with." };
  } else {
    ctx = await requireMember();
  }
  try {
    const r = await selfCheckIn(ctx, reading.data);
    revalidatePath("/me");
    return { ok: true, already: r.status === "already", points: r.points };
  } catch (e) {
    if (e instanceof AttendanceError) return { error: e.message };
    throw e;
  }
}
