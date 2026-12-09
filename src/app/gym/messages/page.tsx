import Link from "next/link";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/shell/app-shell";
import { TemplateEditor } from "@/components/alerts/template-editor";
import { requireStaff } from "@/lib/auth/context";
import { ALERT_KINDS, KIND_LABEL, isAlertKind } from "@/lib/alerts/kinds";
import { sendLog, templateOverrides } from "@/lib/alerts/service";
import { DEFAULT_TEMPLATES, PLACEHOLDERS, TEMPLATE_KEY } from "@/lib/alerts/templates";
import { relativeDay, showDay } from "@/lib/members/dates";

export const metadata = { title: "Messages" };

function kindOf(templateKey: string | null): string {
  const k = templateKey?.replace(/^alert\./, "") ?? "";
  return isAlertKind(k) ? KIND_LABEL[k] : "Message";
}

export default async function MessagesPage() {
  const ctx = await requireStaff();
  const owner = ctx.actor.role === "owner";
  const now = new Date();
  const [log, overrides] = await Promise.all([sendLog(ctx), owner ? templateOverrides(ctx) : Promise.resolve(new Map<string, string>())]);

  return (
    <>
      <PageHeader title="Messages" sub="WhatsApp messages sent from alerts. Until the gym's own WhatsApp number is connected, each one opens WhatsApp on the sender's phone." />
      <div className="grid gap-4">
        <Card className="gap-2">
          <CardHeader>
            <CardTitle>Sent</CardTitle>
            <CardDescription>{owner ? "Everyone's taps, newest first." : "Your taps, newest first."} A tap is logged when WhatsApp opens; the sender can still edit or cancel it there.</CardDescription>
          </CardHeader>
          {log.length ? (
            <ul className="divide-y">
              {log.map((m) => (
                <li key={m.id} className="py-2.5">
                  <div className="flex flex-wrap items-baseline gap-x-2 text-sm">
                    {m.member ? <Link href={`/gym/members/${m.member.id}`} className="font-semibold hover:underline">{m.member.name}</Link> : <span className="font-semibold">Unknown member</span>}
                    <span className="text-xs text-muted-foreground">
                      {kindOf(m.templateKey)} · by {m.senderName} · {showDay(m.sentAt ?? m.createdAt)}, {relativeDay(m.sentAt ?? m.createdAt, now)}
                    </span>
                  </div>
                  <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{m.body}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">Nothing sent yet. Tap WhatsApp on any alert to send one.</p>
          )}
        </Card>

        {owner && (
          <Card className="gap-4">
            <CardHeader>
              <CardTitle>Message templates</CardTitle>
              <CardDescription>
                The text each alert fills in. You can use {PLACEHOLDERS.map((p) => `{${p}}`).join(", ")}.
              </CardDescription>
            </CardHeader>
            {ALERT_KINDS.filter((k) => k !== "follow_up_due").map((k) => (
              <TemplateEditor key={k} kind={k} label={KIND_LABEL[k]} value={overrides.get(TEMPLATE_KEY(k)) ?? null} fallback={DEFAULT_TEMPLATES[k]} />
            ))}
          </Card>
        )}
      </div>
    </>
  );
}
