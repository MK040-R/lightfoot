import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/auth/context";
import { setupProgress } from "@/lib/gym-setup/progress";

/** /gym/setup opens the first step that still needs doing. */
export default async function SetupStart() {
  const ctx = await requireStaff("owner");
  const p = await setupProgress(ctx);
  redirect(`/gym/setup/${p.firstOpen}`);
}
