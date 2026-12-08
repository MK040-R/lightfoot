import { requireStaff } from "@/lib/auth/context";
import { ImportFlow } from "./import-flow";

export const metadata = { title: "Import members" };

export default async function ImportPage() {
  const ctx = await requireStaff("owner");
  const trainers = await ctx.db.staff.findMany({ where: { role: "trainer", active: true }, select: { name: true }, orderBy: { name: "asc" } });
  return <ImportFlow trainerNames={trainers.map((t) => t.name)} />;
}
