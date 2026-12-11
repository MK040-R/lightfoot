import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, CheckCircle2, Circle, PartyPopper } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PackageForm, PlanForm, UpiForm } from "@/components/sales/forms";
import { requireStaff } from "@/lib/auth/context";
import { DEFAULT_HOURS, readHours } from "@/lib/gym-setup/hours";
import { setupProgress } from "@/lib/gym-setup/progress";
import { isStep, neighbours, type SetupStepId } from "@/lib/gym-setup/steps";
import { listTrainers } from "@/lib/gym-setup/trainers";
import { rupees } from "@/lib/memberships/money";
import { listPackages, listPlans } from "@/lib/memberships/queries";
import { ProfileForm } from "@/app/gym/settings/profile-form";
import { BrandForm } from "@/app/gym/settings/brand/brand-form";
import { brandById } from "@/lib/brand";
import { gymHostLabel, rootDomain } from "@/lib/brand/host";
import { EquipmentForm } from "@/app/gym/settings/equipment/equipment-form";
import { WhatsappForm } from "@/app/gym/settings/whatsapp-form";
import { RewardsManager } from "@/components/rewards/manager";
import { ImportFlow } from "@/app/gym/settings/import/import-flow";
import { TrainerListForm } from "@/app/gym/trainers/trainer-list-form";
import { finishSetupAction } from "../actions";
import { GoLive } from "../go-live";
import { StarterPrices } from "../starter-prices";

type Ctx = Awaited<ReturnType<typeof requireStaff>>;

async function appUrl() {
  const env = process.env.NEXT_PUBLIC_APP_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "");
  if (env) return env.replace(/\/$/, "");
  const h = await headers();
  return `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
}

async function GymStep({ ctx }: { ctx: Ctx }) {
  const gym = await ctx.db.gym.findUniqueOrThrow({ where: { id: ctx.gym.id } });
  const hours = readHours(gym.hours);
  return (
    <ProfileForm
      initial={{
        name: gym.name,
        address: gym.address ?? "",
        phone: gym.phone ? gym.phone.replace(/^\+91/, "") : "",
        latitude: gym.latitude?.toString() ?? "",
        longitude: gym.longitude?.toString() ?? "",
        hours: hours ?? DEFAULT_HOURS,
      }}
      hoursSet={Boolean(hours)}
    />
  );
}

async function BrandStep({ ctx }: { ctx: Ctx }) {
  const brand = (await brandById(ctx.gym.id))!;
  return (
    <BrandForm
      gymName={brand.name}
      initial={{ displayName: brand.shortName === brand.name ? "" : brand.shortName, brandColor: brand.color ?? "" }}
      logo={{ url: brand.logoUrl, tone: brand.logoTone }}
      address={gymHostLabel(brand.slug)}
      addressLive={Boolean(rootDomain())}
    />
  );
}

async function PlansStep({ ctx }: { ctx: Ctx }) {
  const [plans, packages] = await Promise.all([listPlans(ctx), listPackages(ctx)]);
  const onSale = [...plans.filter((p) => p.active).map((p) => ({ id: p.id, name: p.name, sub: `${p.durationDays} days`, price: p.pricePaise })),
    ...packages.filter((p) => p.active).map((p) => ({ id: p.id, name: p.name, sub: `${p.sessions} sessions in ${p.validDays} days`, price: p.pricePaise }))];
  return (
    <div className="grid gap-3">
      {onSale.length > 0 && (
        <Card className="gap-2">
          <div className="font-semibold">On sale now</div>
          <ul className="divide-y text-sm">
            {onSale.map((p) => (
              <li key={p.id} className="flex items-center gap-3 py-2">
                <span className="font-medium">{p.name}</span>
                <span className="text-muted-foreground">{p.sub}</span>
                <span className="ml-auto font-semibold tabular-nums">{rupees(p.price)}</span>
              </li>
            ))}
          </ul>
          <Link href="/gym/sales/plans" className="text-sm font-semibold text-accent-blue">Edit prices, freeze days or take one off sale</Link>
        </Card>
      )}
      {onSale.length === 0 && <StarterPrices />}
      <details className="rounded-2xl border bg-card p-4" open={false}>
        <summary className="cursor-pointer font-semibold">{onSale.length ? "Add another plan or PT package" : "Something different? Add your own"}</summary>
        <div className="mt-3 grid gap-4 md:grid-cols-2">
          <div className="grid gap-2"><div className="text-sm font-semibold">Membership plan</div><PlanForm /></div>
          <div className="grid gap-2"><div className="text-sm font-semibold">PT package</div><PackageForm /></div>
        </div>
      </details>
    </div>
  );
}

async function WhatsappStep({ ctx }: { ctx: Ctx }) {
  const gym = await ctx.db.gym.findUniqueOrThrow({ where: { id: ctx.gym.id }, select: { whatsappNumber: true, phone: true } });
  return <WhatsappForm initial={gym.whatsappNumber} contactPhone={gym.phone} />;
}

async function PaymentsStep({ ctx }: { ctx: Ctx }) {
  const account = await ctx.db.paymentAccount.findFirst();
  return (
    <Card>
      <div>
        <div className="font-semibold">Your gym&apos;s UPI ID</div>
        <p className="text-sm text-muted-foreground">
          Members see a QR with the amount already filled in and pay from any UPI app. Money goes straight to your bank; we never touch it.
          You confirm each payment when it shows in your bank app. Cash and card payments are recorded by you or your trainers as usual.
        </p>
      </div>
      <UpiForm upiId={account?.upiId ?? null} upiName={account?.upiName ?? null} gymName={ctx.gym.name} />
      <p className="text-xs text-muted-foreground">Card and netbanking through a payment gateway come later. <Link href="/gym/sales/collect" className="underline">See how the QR looks</Link></p>
    </Card>
  );
}

async function TrainersStep({ ctx }: { ctx: Ctx }) {
  const trainers = (await listTrainers(ctx)).filter((t) => t.active);
  return (
    <div className="grid gap-3">
      {trainers.length > 0 && (
        <Card className="gap-2">
          <div className="font-semibold">Your team</div>
          <ul className="divide-y text-sm">
            {trainers.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center gap-x-3 py-2">
                <Link href={`/gym/trainers/${t.id}`} className="font-medium hover:underline">{t.name}</Link>
                <span className="truncate text-muted-foreground">{t.user.email}</span>
                {t.specialities.length > 0 && <span className="text-xs text-muted-foreground">{t.specialities.join(", ")}</span>}
              </li>
            ))}
          </ul>
        </Card>
      )}
      <TrainerListForm gymName={ctx.gym.name} />
      <p className="text-xs text-muted-foreground">Want to choose a trainer&apos;s password yourself or add a bio? Use <Link href="/gym/trainers" className="underline">Trainers</Link>.</p>
    </div>
  );
}

async function EquipmentStep({ ctx }: { ctx: Ctx }) {
  const rows = await ctx.db.gymEquipment.findMany({ select: { equipmentKey: true, quantity: true } });
  return <EquipmentForm initial={rows.map((r) => ({ key: r.equipmentKey, quantity: r.quantity }))} />;
}

async function MembersStep({ ctx }: { ctx: Ctx }) {
  const [trainers, members] = await Promise.all([
    ctx.db.staff.findMany({ where: { role: "trainer", active: true }, select: { name: true }, orderBy: { name: "asc" } }),
    ctx.db.member.count(),
  ]);
  return (
    <div className="grid gap-3">
      {members > 0 && <p className="text-sm"><b>{members}</b> members are in the app already. Importing again skips anyone with the same mobile number.</p>}
      <ImportFlow trainerNames={trainers.map((t) => t.name)} />
      <p className="text-xs text-muted-foreground">No sheet? Skip this. Members can sign up themselves with the join QR in the next step, and you can add them one by one under Members.</p>
    </div>
  );
}

async function LiveStep({ ctx, steps }: { ctx: Ctx; steps: Awaited<ReturnType<typeof setupProgress>>["steps"] }) {
  const base = await appUrl();
  const trainers = steps.find((s) => s.id === "trainers")!;
  const chores = steps.filter((s) => s.id !== "live");
  const count = await ctx.db.staff.count({ where: { role: "trainer", active: true } });
  return (
    <div className="grid gap-3">
      <Card className="gap-2">
        <div className="font-semibold">Where you are</div>
        <ul className="grid gap-1.5 sm:grid-cols-2">
          {chores.map((s) => (
            <li key={s.id}>
              <Link href={`/gym/setup/${s.id}`} className="flex items-center gap-2 text-sm hover:underline">
                {s.done ? <CheckCircle2 className="size-4 shrink-0 text-good" aria-label="Done" /> : <Circle className="size-4 shrink-0 text-muted-foreground" aria-label="To do" />}
                <span className="font-medium">{s.title}</span>
                <span className="truncate text-muted-foreground">{s.summary}</span>
              </Link>
            </li>
          ))}
        </ul>
        {!trainers.done && <p className="text-xs text-muted-foreground">You can go live without trainers; you&apos;ll run tests and plans yourself until you add them.</p>}
      </Card>
      <GoLive gymName={ctx.gym.name} joinUrl={`${base}/join/${ctx.gym.slug}`} staffUrl={`${base}/login?as=staff`} trainers={count} />
      <Card className="flex-row flex-wrap items-center gap-3">
        <PartyPopper className="size-5 text-brand" aria-hidden />
        <div className="min-w-0 flex-1">
          <div className="font-semibold">All set?</div>
          <p className="text-sm text-muted-foreground">This closes the guide and takes you to your dashboard. Everything here stays editable in Settings.</p>
        </div>
        <form action={finishSetupAction}><Button type="submit" size="lg">Finish setup</Button></form>
      </Card>
    </div>
  );
}

export default async function SetupStepPage({ params }: { params: Promise<{ step: string }> }) {
  const { step } = await params;
  if (!isStep(step)) notFound();
  const ctx = await requireStaff("owner");
  const p = await setupProgress(ctx);
  const me = p.steps.find((s) => s.id === step)!;
  const { prev, next } = neighbours(step as SetupStepId);
  const body = {
    gym: <GymStep ctx={ctx} />,
    brand: <BrandStep ctx={ctx} />,
    plans: <PlansStep ctx={ctx} />,
    payments: <PaymentsStep ctx={ctx} />,
    whatsapp: <WhatsappStep ctx={ctx} />,
    trainers: <TrainersStep ctx={ctx} />,
    equipment: <EquipmentStep ctx={ctx} />,
    members: <MembersStep ctx={ctx} />,
    rewards: <RewardsManager />,
    live: <LiveStep ctx={ctx} steps={p.steps} />,
  }[step as SetupStepId];

  return (
    <section aria-labelledby="step-title" className="grid gap-3">
      <div>
        <h2 id="step-title" className="flex items-center gap-2 text-lg font-semibold">
          {me.title}
          {me.done && me.id !== "live" && <CheckCircle2 className="size-4 text-good" aria-label="Done" />}
        </h2>
        <p className="text-sm text-muted-foreground">{me.why}</p>
      </div>
      {body}
      <div className="mt-2 flex items-center justify-between gap-2 border-t pt-4">
        {prev ? (
          <Button asChild variant="ghost"><Link href={`/gym/setup/${prev.id}`}><ArrowLeft /> {prev.title}</Link></Button>
        ) : <span />}
        {next && (
          <Button asChild variant={me.done ? "default" : "outline"}>
            <Link href={`/gym/setup/${next.id}`}>{me.done ? "Next" : "Skip for now"}: {next.title} <ArrowRight /></Link>
          </Button>
        )}
      </div>
    </section>
  );
}
