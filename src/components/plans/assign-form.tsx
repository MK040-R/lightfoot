"use client";
import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { ActionForm } from "@/components/members/action-form";
import { Input } from "@/components/members/fields";
import { assignPlanAction } from "@/app/gym/plans/actions";

export type AssignMember = { id: string; name: string; status: string; currentPlan: string | null };

/** Tick members to give this plan to. Their current plan, if any, is replaced (it stays in history). */
export function AssignForm({ planId, planName, members }: { planId: string; planName: string; members: AssignMember[] }) {
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const shown = useMemo(() => members.filter((m) => m.name.toLowerCase().includes(q.toLowerCase())), [members, q]);
  const noPlan = members.filter((m) => !m.currentPlan).map((m) => m.id);
  if (!members.length) return <p className="text-sm text-muted-foreground">No members to give it to yet.</p>;
  return (
    <ActionForm action={assignPlanAction} submit={picked.length ? `Give to ${picked.length} member${picked.length === 1 ? "" : "s"}` : "Give plan"} pending="Giving…">
      <input type="hidden" name="id" value={planId} />
      {picked.map((id) => <input key={id} type="hidden" name="memberId" value={id} />)}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-44 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search members" className="pl-9" aria-label="Search members" />
        </div>
        {noPlan.length > 0 && (
          <button type="button" className="text-sm font-semibold text-accent-blue" onClick={() => setPicked((p) => [...new Set([...p, ...noPlan])])}>
            Tick everyone without a plan ({noPlan.length})
          </button>
        )}
        {picked.length > 0 && <button type="button" className="text-sm font-semibold text-muted-foreground" onClick={() => setPicked([])}>Clear</button>}
      </div>
      <ul className="max-h-72 divide-y overflow-y-auto rounded-xl border" aria-label="Members">
        {shown.map((m) => {
          const on = picked.includes(m.id);
          return (
            <li key={m.id}>
              <label className="flex cursor-pointer items-center gap-3 px-3 py-2 text-sm hover:bg-muted">
                <input type="checkbox" checked={on} onChange={() => setPicked((p) => (on ? p.filter((x) => x !== m.id) : [...p, m.id]))} className="size-4 accent-primary" />
                <span className="flex-1 font-medium">{m.name}</span>
                <span className="text-xs text-muted-foreground">{m.currentPlan === planName ? "On this plan" : m.currentPlan ? `On ${m.currentPlan}` : "No plan"}</span>
              </label>
            </li>
          );
        })}
      </ul>
      {picked.some((id) => members.find((m) => m.id === id)?.currentPlan) && (
        <p className="text-xs text-muted-foreground">Members already on a plan move to this one. Their old plan and logged workouts stay in their history.</p>
      )}
    </ActionForm>
  );
}
