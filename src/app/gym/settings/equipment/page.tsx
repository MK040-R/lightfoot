import { requireStaff } from "@/lib/auth/context";
import { EquipmentForm } from "./equipment-form";

export const metadata = { title: "Equipment" };

export default async function EquipmentPage() {
  const ctx = await requireStaff("owner");
  const rows = await ctx.db.gymEquipment.findMany({ select: { equipmentKey: true, quantity: true } });
  return <EquipmentForm initial={rows.map((r) => ({ key: r.equipmentKey, quantity: r.quantity }))} />;
}
