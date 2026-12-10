import { requireStaff } from "@/lib/auth/context";
import { WhatsappForm } from "../whatsapp-form";

export const metadata = { title: "WhatsApp" };

export default async function WhatsappSettingsPage() {
  const ctx = await requireStaff("owner");
  const gym = await ctx.db.gym.findUniqueOrThrow({ where: { id: ctx.gym.id }, select: { whatsappNumber: true, phone: true } });
  return <WhatsappForm initial={gym.whatsappNumber} contactPhone={gym.phone} />;
}
