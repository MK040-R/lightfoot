import { Badge } from "@/components/ui/badge";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ActionButton } from "@/components/members/action-form";
import { PackageForm, PlanForm } from "@/components/sales/forms";
import { setOnSaleAction } from "@/app/gym/sales/actions";
import { requireStaff } from "@/lib/auth/context";
import { rupees } from "@/lib/memberships/money";
import { listPackages, listPlans } from "@/lib/memberships/queries";

export const metadata = { title: "Plans and prices" };

function Row({ title, sub, active, kind, id, children }: { title: string; sub: string; active: boolean; kind: "plan" | "package"; id: string; children: React.ReactNode }) {
  return (
    <li className="grid gap-2 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold">{title}</span>
        {!active && <Badge variant="outline">Off sale</Badge>}
        <span className="text-sm text-muted-foreground">{sub}</span>
        <span className="ml-auto">
          <ActionButton action={setOnSaleAction} fields={{ kind, id, active: active ? "0" : "1" }} variant="ghost">{active ? "Take off sale" : "Put on sale"}</ActionButton>
        </span>
      </div>
      <details><summary className="cursor-pointer text-sm font-semibold text-accent-blue">Edit</summary><div className="mt-2">{children}</div></details>
    </li>
  );
}

export default async function PlansPage() {
  const ctx = await requireStaff("owner");
  const [plans, packages] = await Promise.all([listPlans(ctx), listPackages(ctx)]);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card className="gap-3">
        <CardHeader>
          <CardTitle>Membership plans</CardTitle>
          <CardDescription>What members join on. A price change applies to new sales only; members keep what they paid.</CardDescription>
        </CardHeader>
        <ul className="divide-y">
          {plans.map((p) => (
            <Row key={p.id} kind="plan" id={p.id} active={p.active} title={p.name}
              sub={`${rupees(p.pricePaise)} · ${p.durationDays} days${p.maxFreezeDays != null ? ` · ${p.maxFreezeDays} freeze days` : ""}`}>
              <PlanForm plan={p} />
            </Row>
          ))}
          {plans.length === 0 && <li className="py-2 text-sm text-muted-foreground">No plans yet.</li>}
        </ul>
        <div className="grid gap-3 rounded-xl bg-muted/50 p-3">
          <div className="font-semibold">Add a plan</div>
          <PlanForm />
        </div>
      </Card>

      <Card className="gap-3">
        <CardHeader>
          <CardTitle>PT packages</CardTitle>
          <CardDescription>Sessions with a trainer, used within a number of days. Trainers mark each session done on the member&apos;s profile.</CardDescription>
        </CardHeader>
        <ul className="divide-y">
          {packages.map((p) => (
            <Row key={p.id} kind="package" id={p.id} active={p.active} title={p.name} sub={`${rupees(p.pricePaise)} · ${p.sessions} sessions in ${p.validDays} days`}>
              <PackageForm pack={p} />
            </Row>
          ))}
          {packages.length === 0 && <li className="py-2 text-sm text-muted-foreground">No PT packages yet.</li>}
        </ul>
        <div className="grid gap-3 rounded-xl bg-muted/50 p-3">
          <div className="font-semibold">Add a PT package</div>
          <PackageForm />
        </div>
      </Card>
    </div>
  );
}
