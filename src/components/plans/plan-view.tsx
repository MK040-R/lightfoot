import { cuesFor, doseText, type PlanContent } from "@/lib/plans/content";

/** A plan's days and exercises, read-only. */
export function PlanView({ content, cues }: { content: PlanContent; cues?: boolean }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {content.days.map((d, i) => (
        <section key={i} className="rounded-xl border p-3">
          <h3 className="mb-2 text-sm font-bold">{d.name} <span className="font-normal text-muted-foreground">· {d.items.length} exercises</span></h3>
          <ol className="grid gap-2">
            {d.items.map((it, j) => (
              <li key={j} className="flex gap-2 text-sm">
                <span className="w-4 shrink-0 text-right text-muted-foreground tabular-nums">{j + 1}</span>
                <div>
                  <div className="font-medium">{it.name}</div>
                  <div className="text-xs text-muted-foreground">{[doseText(it), it.note].filter(Boolean).join(" · ")}</div>
                  {cues && cuesFor(it.ref).length > 0 && <div className="text-xs text-muted-foreground italic">{cuesFor(it.ref).join(". ")}.</div>}
                </div>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}
