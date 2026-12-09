import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { PageHeader } from "@/components/shell/app-shell";
import { Card } from "@/components/ui/card";
import { SellForm } from "@/components/sales/sell-form";
import { can } from "@/lib/access";
import { requireStaff } from "@/lib/auth/context";
import { indiaDay } from "@/lib/members/dates";
import { listPackages, listPlans, paymentAccount, visibleMemberForSale } from "@/lib/memberships/queries";
import { renewalStart } from "@/lib/memberships/state";
import { UPI_ID } from "@/lib/payments/collect";

export const metadata = { title: "Join and pay" };

export default async function SellPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ mode?: string }> }) {
  const ctx = await requireStaff();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id) || !can(ctx.actor, "sales.sell")) notFound();
  const m = await visibleMemberForSale(ctx, id);
  if (!m || m.status === "closed") notFound();
  const sp = await searchParams;
  const isLead = m.status === "enquiry" || m.status === "trial";
  const mode = isLead ? "join" : sp.mode === "pt" ? "pt" : "renew";
  const today = indiaDay(new Date());
  const [plans, packages, trainers, subs, account] = await Promise.all([
    listPlans(ctx, true),
    listPackages(ctx, true),
    ctx.db.staff.findMany({ where: { role: "trainer", active: true }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    ctx.db.subscription.findMany({ where: { memberId: m.id } }),
    paymentAccount(ctx),
  ]);
  const upi = account?.upiId && UPI_ID.test(account.upiId) ? { upiId: account.upiId, payee: account.upiName || ctx.gym.name } : null;
  const title = mode === "join" ? `${m.name} joins` : mode === "renew" ? `Renew ${m.name}` : `PT for ${m.name}`;

  return (
    <>
      <p className="mb-3">
        <Link href={`/gym/members/${m.id}`} className="inline-flex items-center gap-1 text-sm font-semibold text-accent-blue hover:underline">
          <ChevronLeft className="size-4" /> {m.name}
        </Link>
      </p>
      <PageHeader title={title} sub={mode === "renew" ? "The new membership starts the day after the current one ends." : undefined} />
      <Card className="max-w-2xl">
        <SellForm
          memberId={m.id}
          memberName={m.name}
          mode={mode}
          plans={plans}
          packages={packages}
          trainers={trainers}
          defaultTrainerId={m.trainerId}
          startsOn={renewalStart(subs, today)}
          today={today}
          upi={upi}
        />
      </Card>
    </>
  );
}
