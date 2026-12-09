"use client";
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";

/** The gym's UPI QR with the amount filled in. Any UPI app scans it; on a phone, the button opens one. */
export function UpiQr({ uri, caption, size = 200, showAppButton = true }: { uri: string; caption?: string; size?: number; showAppButton?: boolean }) {
  const [svg, setSvg] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    QRCode.toString(uri, { type: "svg", margin: 1, errorCorrectionLevel: "M" }).then((s) => live && setSvg(s)).catch(() => live && setSvg(null));
    return () => { live = false; };
  }, [uri]);
  return (
    <div className="flex flex-col items-center gap-2">
      <div
        role="img"
        aria-label={caption ?? "UPI QR code"}
        className="rounded-xl border bg-white p-2"
        style={{ width: size, height: size }}
        // SVG made locally by the qrcode library from our own upi:// link.
        dangerouslySetInnerHTML={svg ? { __html: svg } : undefined}
      />
      {caption && <p className="text-center text-sm text-muted-foreground">{caption}</p>}
      {showAppButton && (
        <Button asChild variant="outline" size="sm" className="lg:hidden">
          <a href={uri}><Smartphone /> Pay in a UPI app</a>
        </Button>
      )}
    </div>
  );
}
