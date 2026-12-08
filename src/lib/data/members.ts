import { memberScope } from "@/lib/access";
import type { Ctx } from "@/lib/auth/context";

/** Members the signed-in actor may see: owner all, trainer assigned, member self. */
export function listMembers(ctx: Pick<Ctx, "actor" | "db">) {
  return ctx.db.member.findMany({
    where: memberScope(ctx.actor),
    orderBy: { name: "asc" },
    select: { id: true, name: true, phone: true, status: true, track: true, trainer: { select: { name: true } } },
  });
}

/** One member, or null if it isn't visible to this actor (other gym, or not their member). */
export function getMember(ctx: Pick<Ctx, "actor" | "db">, id: string) {
  return ctx.db.member.findFirst({ where: { AND: [{ id }, memberScope(ctx.actor)] } });
}
