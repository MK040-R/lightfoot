import "server-only";
import type { GymDb } from "@/lib/db/scoped";
import { readHours } from "./hours";
import { stepStates, isBlank, type SetupFacts } from "./steps";

type Ctx = { db: GymDb; gym: { id: string } };

export async function setupFacts(ctx: Ctx): Promise<SetupFacts> {
  const [gym, plans, packages, account, trainers, equipment, members, rewards] = await Promise.all([
    ctx.db.gym.findUniqueOrThrow({ where: { id: ctx.gym.id }, select: { address: true, hours: true, latitude: true, longitude: true, brandColor: true, logoTone: true, whatsappNumber: true, setupDoneAt: true } }),
    ctx.db.membershipPlan.count({ where: { active: true } }),
    ctx.db.ptPackage.count({ where: { active: true } }),
    ctx.db.paymentAccount.findFirst({ select: { upiId: true } }),
    ctx.db.staff.count({ where: { role: "trainer", active: true } }),
    ctx.db.gymEquipment.count(),
    ctx.db.member.count(),
    ctx.db.reward.count({ where: { active: true } }),
  ]);
  return {
    address: Boolean(gym.address?.trim()),
    hours: readHours(gym.hours) !== null,
    pin: gym.latitude !== null && gym.longitude !== null,
    brand: Boolean(gym.brandColor || gym.logoTone),
    plans,
    packages,
    upi: Boolean(account?.upiId),
    trainers,
    equipment,
    members,
    whatsapp: Boolean(gym.whatsappNumber),
    rewards,
    doneAt: gym.setupDoneAt,
  };
}

export async function setupProgress(ctx: Ctx) {
  const facts = await setupFacts(ctx);
  const steps = stepStates(facts);
  const left = steps.filter((s) => !s.done && s.id !== "live");
  return { facts, steps, left: left.length, firstOpen: left[0]?.id ?? "live", blank: isBlank(facts), finished: facts.doneAt !== null };
}
