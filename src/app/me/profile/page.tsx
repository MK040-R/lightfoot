import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/shell/app-shell";
import { requireMember } from "@/lib/auth/context";

export const metadata = { title: "Me" };

export default async function ProfilePage() {
  const { actor, db } = await requireMember();
  const me = await db.member.findUniqueOrThrow({ where: { id: actor.memberId }, select: { name: true, phone: true } });
  return (
    <>
      <PageHeader title="Me" />
      <Card>
        <dl className="grid gap-3 text-sm">
          <div><dt className="text-muted-foreground">Name</dt><dd className="font-semibold">{me.name}</dd></div>
          <div><dt className="text-muted-foreground">Phone</dt><dd className="font-semibold">{me.phone}</dd></div>
        </dl>
      </Card>
    </>
  );
}
