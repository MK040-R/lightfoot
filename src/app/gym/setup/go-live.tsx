"use client";
import { useState } from "react";
import Link from "next/link";
import { Check, Copy, MessageCircle, Printer, QrCode, UserCog } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

function CopyButton({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <Button size="sm" variant="outline" onClick={async () => { await navigator.clipboard.writeText(text); setDone(true); }}>
      {done ? <Check /> : <Copy />} {done ? "Copied" : label}
    </Button>
  );
}

/** The three things that put the app in front of people: posters on the wall, the join link, trainer sign-in. */
export function GoLive({ gymName, joinUrl, staffUrl, trainers }: { gymName: string; joinUrl: string; staffUrl: string; trainers: number }) {
  const invite = `${gymName} now has its own app. Check in, see your plan and pay from your phone. Sign up here: ${joinUrl}`;
  return (
    <div className="grid gap-3 md:grid-cols-3">
      <Card className="items-start">
        <Printer className="size-5 text-brand" aria-hidden />
        <div>
          <div className="font-semibold">Print the QR posters</div>
          <p className="text-sm text-muted-foreground">Check-in QR by the entrance, join QR at the front desk. Each prints on its own page.</p>
        </div>
        <Button asChild size="sm" className="mt-auto"><Link href="/print/qr-posters" target="_blank"><QrCode /> Open posters</Link></Button>
      </Card>
      <Card className="items-start">
        <MessageCircle className="size-5 text-brand" aria-hidden />
        <div>
          <div className="font-semibold">Tell your members</div>
          <p className="text-sm text-muted-foreground">Send the join link to your members&apos; WhatsApp group. Imported members sign up with the same mobile number and land on their own profile.</p>
        </div>
        <div className="mt-auto flex flex-wrap gap-2">
          <Button asChild size="sm"><a href={`https://wa.me/?text=${encodeURIComponent(invite)}`} target="_blank" rel="noreferrer"><MessageCircle /> Share on WhatsApp</a></Button>
          <CopyButton text={joinUrl} label="Copy link" />
        </div>
      </Card>
      <Card className="items-start">
        <UserCog className="size-5 text-brand" aria-hidden />
        <div>
          <div className="font-semibold">Get trainers signed in</div>
          <p className="text-sm text-muted-foreground">
            {trainers ? `${trainers} trainer${trainers === 1 ? " has" : "s have"} a login. ` : "No trainers yet. "}
            They sign in here with their email and password. Lost a password? Set a new one from their page.
          </p>
        </div>
        <div className="mt-auto flex flex-wrap gap-2">
          <CopyButton text={staffUrl} label="Copy sign-in link" />
          <Button asChild size="sm" variant="ghost"><Link href="/gym/trainers">Trainers</Link></Button>
        </div>
      </Card>
    </div>
  );
}
