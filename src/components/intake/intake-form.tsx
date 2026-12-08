"use client";
import { useActionState, useMemo, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import {
  CHRONIC_OPTIONS, GOALS, HEART_OPTIONS, MEDICATION_KEY, PAIN_OPTIONS, PREGNANCY_OPTIONS, SURGERY_WHEN, SURGERY_WHERE,
  WARNING_QUESTIONS, type GoalKey,
} from "@/lib/intake/catalogue";
import { CONSENT_WORDING, NOT_MEDICAL_ADVICE } from "@/lib/consent/wording";
import type { ConditionEntry } from "@/lib/intake/schema";

export type IntakeFormState = { error?: string };
export type IntakeInitial = { heightCm: number; weightKg: number; goal: GoalKey; goalNote?: string | null; conditions: ConditionEntry[] };

type Opt = { key: string; label: string; detail?: boolean };
type Question = {
  id: string;
  q: string;
  hint?: string;
  /** Key added on "yes" with no sub-choice. */
  key?: string;
  single?: readonly Opt[];
  singleLabel?: string;
  multi?: readonly Opt[];
  multiLabel?: string;
};

const QUESTIONS: Question[] = [
  ...WARNING_QUESTIONS.map((w) => ({ id: w.key, q: w.q, key: w.key })),
  { id: "heart", q: "Has a doctor ever said you have a heart condition or high blood pressure?", single: HEART_OPTIONS },
  { id: "chronic", q: "Do you have a long-term health condition?", multi: CHRONIC_OPTIONS, multiLabel: "Which ones?" },
  {
    id: "surgery", q: "Have you had surgery in the last 12 months?",
    single: SURGERY_WHEN, singleLabel: "When?", multi: SURGERY_WHERE, multiLabel: "Where?",
  },
  { id: "pain", q: "Do you have any pain or injury right now?", multi: PAIN_OPTIONS, multiLabel: "Where? Pick all that fit." },
  {
    id: "pregnancy", q: "Are you pregnant, or have you had a baby in the last 12 weeks?",
    hint: "Answer No if this doesn't apply to you.", single: PREGNANCY_OPTIONS,
  },
  { id: "medication", q: "Do you take medicine regularly for any condition?", key: MEDICATION_KEY },
];

const optionKeys = (q: Question) => [...(q.single ?? []), ...(q.multi ?? [])].map((o) => o.key);

function initialAnswers(initial?: IntakeInitial) {
  const keys = new Set(initial?.conditions.map((c) => c.key));
  const answers: Record<string, boolean | undefined> = {};
  if (initial) for (const q of QUESTIONS) answers[q.id] = q.key ? keys.has(q.key) : optionKeys(q).some((k) => keys.has(k));
  const details: Record<string, string> = {};
  for (const c of initial?.conditions ?? []) if (c.detail) details[c.key] = c.detail;
  return { answers, picks: keys, details };
}

/** Problem with the health answers, or null if every question is answered fully. */
function healthProblem(answers: Record<string, boolean | undefined>, picks: Set<string>): string | null {
  for (const q of QUESTIONS) {
    if (answers[q.id] === undefined) return "Answer every question with Yes or No.";
    if (!answers[q.id]) continue;
    if (q.single && !q.single.some((o) => picks.has(o.key))) return `Pick an answer for: ${q.q}`;
    if (q.multi && !q.multi.some((o) => picks.has(o.key))) return `Pick at least one for: ${q.q}`;
  }
  return null;
}

function buildConditions(answers: Record<string, boolean | undefined>, picks: Set<string>, details: Record<string, string>): ConditionEntry[] {
  const out: ConditionEntry[] = [];
  for (const q of QUESTIONS) {
    if (!answers[q.id]) continue;
    if (q.key) out.push({ key: q.key });
    for (const o of [...(q.single ?? []), ...(q.multi ?? [])]) {
      if (!picks.has(o.key)) continue;
      const detail = o.detail ? details[o.key]?.trim() : undefined;
      out.push(detail ? { key: o.key, detail } : { key: o.key });
    }
  }
  return out;
}

/**
 * Intake: about you → health → before you start. Shared by the member's own sign-up and by the
 * trainer doing intake on their phone (who="trainer" words it for reading to the member).
 */
export function IntakeForm({
  gymName, who, action, initial, submitLabel = "Finish",
}: {
  gymName: string;
  who: "self" | "trainer";
  action: (state: IntakeFormState, form: FormData) => Promise<IntakeFormState>;
  initial?: IntakeInitial;
  submitLabel?: string;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const [step, setStep] = useState(0);
  const [stepError, setStepError] = useState<string | null>(null);

  const [height, setHeight] = useState(initial ? String(initial.heightCm) : "");
  const [weight, setWeight] = useState(initial ? String(initial.weightKg) : "");
  const [goal, setGoal] = useState<GoalKey | undefined>(initial?.goal);
  const [goalNote, setGoalNote] = useState(initial?.goalNote ?? "");

  const init = useMemo(() => initialAnswers(initial), [initial]);
  const [answers, setAnswers] = useState(init.answers);
  const [picks, setPicks] = useState<Set<string>>(init.picks);
  const [details, setDetails] = useState(init.details);
  const [agree, setAgree] = useState(false);

  const you = who === "self" ? "you" : "they";
  const your = who === "self" ? "your" : "their";

  function next() {
    if (step === 0) {
      const h = Number(height), w = Number(weight);
      if (!height || !Number.isFinite(h)) return setStepError("Enter height in centimetres.");
      if (!weight || !Number.isFinite(w)) return setStepError("Enter weight in kilograms.");
      if (!goal) return setStepError("Pick a goal.");
    }
    if (step === 1) {
      const p = healthProblem(answers, picks);
      if (p) return setStepError(p);
    }
    setStepError(null);
    setStep((s) => s + 1);
    window.scrollTo({ top: 0 });
  }

  function setAnswer(q: Question, yes: boolean) {
    setAnswers((a) => ({ ...a, [q.id]: yes }));
    if (!yes) setPicks((p) => new Set([...p].filter((k) => !optionKeys(q).includes(k))));
  }
  function pickSingle(opts: readonly Opt[], key: string) {
    setPicks((p) => new Set([...[...p].filter((k) => !opts.some((o) => o.key === k)), key]));
  }
  function toggle(key: string) {
    setPicks((p) => {
      const n = new Set(p);
      if (n.has(key)) n.delete(key);
      else n.add(key);
      return n;
    });
  }

  const payload = JSON.stringify({
    heightCm: Number(height),
    weightKg: Number(weight),
    goal,
    goalNote: goal === "event_prep" ? goalNote : undefined,
    conditions: buildConditions(answers, picks, details),
    agreeData: agree,
  });

  const steps = ["About " + (who === "self" ? "you" : "them"), "Health", "Before " + you + " start"];

  return (
    <div className="flex flex-col gap-4">
      <ol className="flex gap-2" aria-label="Steps">
        {steps.map((s, i) => (
          <li key={s} className="flex-1" aria-current={i === step ? "step" : undefined}>
            <div className={cn("h-1.5 rounded-full", i <= step ? "bg-brand" : "bg-border")} />
            <div className={cn("mt-1 text-xs", i === step ? "font-semibold text-foreground" : "text-muted-foreground")}>{s}</div>
          </li>
        ))}
      </ol>

      {step === 0 && (
        <Card>
          <h2 className="text-lg font-semibold">About {who === "self" ? "you" : "them"}</h2>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-2">
              <Label htmlFor="height">Height (cm)</Label>
              <Input id="height" inputMode="decimal" value={height} onChange={(e) => setHeight(e.target.value)} placeholder="170" />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="weight">Weight (kg)</Label>
              <Input id="weight" inputMode="decimal" value={weight} onChange={(e) => setWeight(e.target.value)} placeholder="70" />
            </div>
          </div>
          <fieldset className="grid gap-2">
            <legend className="mb-2 text-sm font-medium">What&apos;s {your} main goal?</legend>
            {GOALS.map((g) => (
              <label
                key={g.key}
                className={cn(
                  "flex cursor-pointer items-start gap-3 rounded-xl border p-3",
                  goal === g.key ? "border-brand bg-brand-soft" : "bg-card",
                )}
              >
                <input type="radio" name="goal-choice" className="mt-1 accent-brand" checked={goal === g.key} onChange={() => setGoal(g.key)} />
                <span>
                  <span className="block font-semibold">{g.label}</span>
                  <span className="block text-sm text-muted-foreground">{g.hint}</span>
                </span>
              </label>
            ))}
          </fieldset>
          {goal === "event_prep" && (
            <div className="grid gap-2">
              <Label htmlFor="goal-note">What are {you} training for, and when? (optional)</Label>
              <Input id="goal-note" maxLength={120} value={goalNote} onChange={(e) => setGoalNote(e.target.value)} placeholder="Half marathon in March" />
            </div>
          )}
        </Card>
      )}

      {step === 1 && (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-muted-foreground">
            These help {your} trainer keep {who === "self" ? "you" : "them"} safe. Only {gymName}&apos;s owner and {your} trainer see them.
          </p>
          {QUESTIONS.map((q) => (
            <Card key={q.id} className="gap-3">
              <fieldset className="flex flex-col gap-3">
                <legend className="font-medium">{q.q}</legend>
                {q.hint && <p className="-mt-2 text-sm text-muted-foreground">{q.hint}</p>}
                <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={q.q}>
                  {[true, false].map((yes) => (
                    <button
                      key={String(yes)}
                      type="button"
                      role="radio"
                      aria-checked={answers[q.id] === yes}
                      onClick={() => setAnswer(q, yes)}
                      className={cn(
                        "h-10 rounded-lg border text-sm font-semibold",
                        answers[q.id] === yes ? "border-brand bg-brand text-white" : "bg-card hover:bg-muted",
                      )}
                    >
                      {yes ? "Yes" : "No"}
                    </button>
                  ))}
                </div>
                {answers[q.id] && q.single && (
                  <OptionList label={q.singleLabel} type="radio" name={`${q.id}-single`} opts={q.single} picks={picks} onPick={(k) => pickSingle(q.single!, k)} details={details} setDetails={setDetails} />
                )}
                {answers[q.id] && q.multi && (
                  <OptionList label={q.multiLabel} type="checkbox" name={`${q.id}-multi`} opts={q.multi} picks={picks} onPick={toggle} details={details} setDetails={setDetails} />
                )}
              </fieldset>
            </Card>
          ))}
        </div>
      )}

      {step === 2 && (
        <form action={formAction} className="flex flex-col gap-3">
          <input type="hidden" name="payload" value={payload} />
          {who === "trainer" && <Alert variant="info">Read these to the member. Tick the box only if they agree.</Alert>}
          <Card className="gap-3">
            <h2 className="text-lg font-semibold">{who === "self" ? "Your" : "Their"} details and health answers</h2>
            <label className="flex cursor-pointer items-start gap-3 text-sm">
              <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-brand" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
              <span>{CONSENT_WORDING.data_health.text(gymName)}</span>
            </label>
          </Card>
          <Card className="gap-2">
            <h2 className="text-lg font-semibold">About {your} movement test</h2>
            <p className="text-sm">{CONSENT_WORDING.test_recording.text()}</p>
          </Card>
          <p className="px-1 text-sm text-muted-foreground">{NOT_MEDICAL_ADVICE}</p>
          {(state.error || stepError) && <Alert variant="bad">{state.error ?? stepError}</Alert>}
          <div className="flex gap-2">
            <Button type="button" variant="outline" size="lg" onClick={() => setStep(1)}>Back</Button>
            <Button type="submit" size="lg" className="flex-1" disabled={pending || !agree}>{pending ? "Saving…" : submitLabel}</Button>
          </div>
        </form>
      )}

      {step < 2 && (
        <>
          {stepError && <Alert variant="bad">{stepError}</Alert>}
          <div className="flex gap-2">
            {step > 0 && <Button type="button" variant="outline" size="lg" onClick={() => setStep(step - 1)}>Back</Button>}
            <Button type="button" size="lg" className="flex-1" onClick={next}>Next</Button>
          </div>
        </>
      )}
    </div>
  );
}

function OptionList({
  label, type, name, opts, picks, onPick, details, setDetails,
}: {
  label?: string;
  type: "radio" | "checkbox";
  name: string;
  opts: readonly Opt[];
  picks: Set<string>;
  onPick: (key: string) => void;
  details: Record<string, string>;
  setDetails: React.Dispatch<React.SetStateAction<Record<string, string>>>;
}) {
  return (
    <div className="flex flex-col gap-2 border-l-2 border-brand-soft pl-3">
      {label && <div className="text-sm font-medium">{label}</div>}
      {opts.map((o) => (
        <div key={o.key}>
          <label className="flex cursor-pointer items-start gap-3 py-1 text-sm">
            <input type={type} name={name} className="mt-0.5 size-4 shrink-0 accent-brand" checked={picks.has(o.key)} onChange={() => onPick(o.key)} />
            <span>{o.label}</span>
          </label>
          {o.detail && picks.has(o.key) && (
            <Input
              aria-label={`${o.label}: tell us more`}
              className="mt-1"
              maxLength={200}
              placeholder="Tell us more (optional)"
              value={details[o.key] ?? ""}
              onChange={(e) => setDetails((d) => ({ ...d, [o.key]: e.target.value }))}
            />
          )}
        </div>
      ))}
    </div>
  );
}
