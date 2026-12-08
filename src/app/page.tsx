import { redirect } from "next/navigation";
import { getContext } from "@/lib/auth/context";
import { homeFor } from "@/lib/auth/resolve";

export default async function Root() {
  const ctx = await getContext();
  redirect(ctx ? homeFor(ctx.actor) : "/login");
}
