"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import type { StepState } from "@/lib/gym-setup/steps";

/** The guide's steps: a sticky list on laptop, a scrolling strip on phone. Any step can be opened in any order. */
export function SetupRail({ steps }: { steps: Pick<StepState, "id" | "title" | "done" | "summary">[] }) {
  const path = usePathname();
  const current = steps.find((s) => path === `/gym/setup/${s.id}`)?.id;
  return (
    <nav aria-label="Setup steps">
      <ol className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 lg:mx-0 lg:grid lg:gap-1 lg:overflow-visible lg:px-0">
        {steps.map((s, i) => {
          const on = s.id === current;
          return (
            <li key={s.id} className="shrink-0">
              <Link
                href={`/gym/setup/${s.id}`}
                aria-current={on ? "step" : undefined}
                className={cn(
                  "relative flex items-center gap-2.5 rounded-full border px-3 py-1.5 text-sm lg:rounded-xl lg:border-0 lg:px-3 lg:py-2",
                  on ? "border-brand bg-brand text-white lg:bg-brand-soft lg:text-foreground" : "bg-card hover:bg-muted lg:bg-transparent",
                )}
              >
                <span
                  className={cn(
                    "grid size-6 shrink-0 place-items-center rounded-full text-xs font-bold",
                    s.done ? "bg-good text-white" : on ? "bg-white text-brand lg:bg-brand lg:text-white" : "bg-muted text-muted-foreground",
                  )}
                  aria-hidden
                >
                  {s.done ? <Check className="size-3.5" /> : i + 1}
                </span>
                <span className="min-w-0">
                  <span className={cn("block font-semibold whitespace-nowrap", !on && !s.done && "lg:font-medium")}>{s.title}</span>
                  <span className="hidden truncate text-xs text-muted-foreground lg:block">{s.summary}</span>
                </span>
                <span className="sr-only">{s.done ? "(done)" : "(to do)"}</span>
              </Link>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
