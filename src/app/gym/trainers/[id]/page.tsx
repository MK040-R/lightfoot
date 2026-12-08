import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { PageHeader } from "@/components/shell/app-shell";
import { requireStaff } from "@/lib/auth/context";
import { TrainerDetail } from "./trainer-detail";

export const metadata = { title: "Trainer" };

export default async function TrainerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireStaff("owner");
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const t = await ctx.db.staff.findFirst({
    where: { id, role: "trainer" },
    select: {
      id: true, name: true, active: true, bio: true, specialities: true, ptPricePaise: true,
      user: { select: { email: true } },
      _count: { select: { members: { where: { status: { notIn: ["gone", "closed"] } } } } },
    },
  });
  if (!t) notFound();
  return (
    <>
      <Link href="/gym/trainers" className="mb-2 inline-flex items-center gap-1 text-sm font-semibold text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-4" /> Trainers
      </Link>
      <PageHeader title={t.name} sub={`${t.user.email ?? ""} · ${t._count.members} member${t._count.members === 1 ? "" : "s"} assigned`} />
      <TrainerDetail
        trainer={{
          id: t.id,
          active: t.active,
          members: t._count.members,
          name: t.name,
          bio: t.bio ?? "",
          specialities: t.specialities.join(", "),
          ptPrice: t.ptPricePaise === null ? "" : String(t.ptPricePaise / 100),
        }}
      />
    </>
  );
}
