import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function Forbidden() {
  return (
    <div className="grid min-h-[60dvh] place-items-center px-4 text-center">
      <div>
        <h1 className="text-2xl font-semibold">You don&apos;t have access to this page</h1>
        <p className="mt-2 text-muted-foreground">Your account can&apos;t open this part of Lightfoot.</p>
        <Button asChild className="mt-4"><Link href="/">Go to my home</Link></Button>
      </div>
    </div>
  );
}
