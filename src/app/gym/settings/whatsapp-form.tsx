"use client";
import { useState, useTransition } from "react";
import { Check, ExternalLink, MessageCircle } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { saveWhatsappAction } from "./actions";

const show = (e164: string | null) => (e164 ? e164.replace(/^\+91(\d{5})(\d{5})$/, "$1 $2") : "");

/** The gym's WhatsApp number, with how sending works today and what the Business API would add. */
export function WhatsappForm({ initial, contactPhone }: { initial: string | null; contactPhone: string | null }) {
  const [value, setValue] = useState(show(initial));
  const [saved, setSaved] = useState<string | null>(initial);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const [pending, start] = useTransition();
  const save = () => start(async () => {
    setError(null); setOk(false);
    const res = await saveWhatsappAction(value);
    if (!res.ok) return setError(res.error);
    setSaved(res.number); setOk(true);
  });
  return (
    <div className="grid gap-3">
      <Card>
        <div>
          <div className="flex items-center gap-2 font-semibold"><MessageCircle className="size-4 text-brand" aria-hidden /> Your gym&apos;s WhatsApp number</div>
          <p className="text-sm text-muted-foreground">Members get a &quot;WhatsApp us&quot; button on their app and on your join page that opens a chat with this number.</p>
        </div>
        <div className="grid gap-2 sm:max-w-sm">
          <Label htmlFor="g-wa">WhatsApp number</Label>
          <div className="flex gap-2">
            <Input id="g-wa" type="tel" inputMode="tel" placeholder="98765 43210" value={value} onChange={(e) => setValue(e.target.value)} />
            <Button onClick={save} disabled={pending}>{pending ? "Saving…" : "Save"}</Button>
          </div>
          {contactPhone && show(contactPhone) !== value && (
            <button type="button" className="justify-self-start text-xs font-semibold text-accent-blue" onClick={() => setValue(show(contactPhone))}>Same as the gym&apos;s contact number ({show(contactPhone)})</button>
          )}
        </div>
        {error && <Alert variant="bad">{error}</Alert>}
        {ok && <Alert variant="good"><Check /> {saved ? "Saved. Members now see “WhatsApp us”." : "Removed. Members won't see the button."}</Alert>}
        {saved && (
          <Button asChild variant="outline" size="sm" className="justify-self-start">
            <a href={`https://wa.me/${saved.replace(/^\+/, "")}`} target="_blank" rel="noreferrer"><ExternalLink /> Try it: open a chat with this number</a>
          </Button>
        )}
      </Card>

      <Card className="gap-2">
        <div className="font-semibold">Sending messages from the gym&apos;s number</div>
        <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
          <li>Reminders, receipts and logins in Lightfoot open WhatsApp with the message typed out. You press send, and it goes from whichever WhatsApp that phone uses.</li>
          <li>To send from the gym&apos;s number, install <b>WhatsApp Business</b> with this number on the front-desk phone. Add trainers&apos; phones or a laptop as <b>linked devices</b> (Settings → Linked devices) so they can send from it too.</li>
        </ul>
        <div className="rounded-xl bg-muted/60 p-3 text-sm">
          <div className="font-semibold">Coming later: automatic messages</div>
          <p className="text-muted-foreground">
            Sending without anyone pressing send (renewal reminders, receipts) needs the WhatsApp Business Platform.
            That means a verified Meta business account, message templates approved by Meta, and a per-message charge paid to Meta.
            Your number can stay on the WhatsApp Business app at the same time. We&apos;ll connect it once Lightfoot&apos;s own Meta business is set up.
          </p>
        </div>
      </Card>
    </div>
  );
}
