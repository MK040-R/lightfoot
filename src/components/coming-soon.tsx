import { Construction } from "lucide-react";
import { Card } from "@/components/ui/card";

/** Placeholder for screens owned by a later wave. Replace the whole page when building it. */
export function ComingSoon({ wave, what }: { wave: number; what: string }) {
  return (
    <Card className="items-start">
      <div className="flex items-center gap-2 text-muted-foreground">
        <Construction className="size-4" aria-hidden />
        <span className="text-sm font-semibold">Coming in wave {wave}</span>
      </div>
      <p className="text-sm text-muted-foreground">{what}</p>
    </Card>
  );
}
