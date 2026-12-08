import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { healthScreen } from "@/lib/intake/screen";
import { intakeInputSchema } from "@/lib/intake/schema";
import { CONDITION_KEYS, CONDITION_LABELS } from "@/lib/intake/catalogue";
import library from "@/data/exercise-library.json";
import { safeJoinPath } from "@/lib/join/next";
import { formatPhone } from "@/lib/member-format";

const base = { heightCm: 170, weightKg: 70, goal: "strength_fitness", conditions: [], agreeData: true };

describe("health screen", () => {
  it("is green with nothing to note", () => expect(healthScreen([]).level).toBe("green"));
  it("is amber for conditions that need a trainer's check", () => {
    expect(healthScreen(["knee_pain", "diabetes"]).level).toBe("amber");
    expect(healthScreen(["surgery_past_year", "knee_surgery_12m"]).level).toBe("amber");
    expect(healthScreen(["heart_or_bp_controlled"]).level).toBe("amber");
  });
  it.each(["chest_pain", "dizziness_fainting", "doctor_supervised_only", "hypertension_uncontrolled", "surgery_recent"])(
    "is red for %s, and says why",
    (key) => expect(healthScreen(["knee_pain", key])).toEqual({ level: "red", redReasons: [key] }),
  );
});

describe("intake input", () => {
  it("accepts a plain intake", () => expect(intakeInputSchema.safeParse(base).success).toBe(true));
  it("needs the data tick", () => expect(intakeInputSchema.safeParse({ ...base, agreeData: false }).success).toBe(false));
  it("checks height and weight ranges in metric", () => {
    expect(intakeInputSchema.safeParse({ ...base, heightCm: 5.7 }).success).toBe(false); // feet, not cm
    expect(intakeInputSchema.safeParse({ ...base, weightKg: 400 }).success).toBe(false);
  });
  it("refuses unknown condition keys and duplicates", () => {
    expect(intakeInputSchema.safeParse({ ...base, conditions: [{ key: "made_up" }] }).success).toBe(false);
    expect(intakeInputSchema.safeParse({ ...base, conditions: [{ key: "knee_pain" }, { key: "knee_pain" }] }).success).toBe(false);
  });
  it("needs both when and where for surgery", () => {
    expect(intakeInputSchema.safeParse({ ...base, conditions: [{ key: "surgery_recent" }] }).success).toBe(false);
    expect(intakeInputSchema.safeParse({ ...base, conditions: [{ key: "knee_surgery_12m" }] }).success).toBe(false);
    expect(intakeInputSchema.safeParse({ ...base, conditions: [{ key: "surgery_recent" }, { key: "knee_surgery_12m" }] }).success).toBe(true);
  });
  it("allows only one pregnancy answer", () => {
    expect(intakeInputSchema.safeParse({ ...base, conditions: [{ key: "pregnancy" }, { key: "postpartum_12wk" }] }).success).toBe(false);
  });
});

describe("condition catalogue", () => {
  it("covers every exercise library tag a member can recognise (the lumbar ones are for trainers)", () => {
    const tags = new Set<string>();
    for (const e of (library as unknown as { exercises: { contraindications: Record<string, string> }[] }).exercises) {
      for (const t of Object.keys(e.contraindications ?? {})) tags.add(t);
    }
    const missing = [...tags].filter((t) => !CONDITION_KEYS.includes(t) && !t.startsWith("lumbar_"));
    expect(missing).toEqual([]);
  });
  it("has a plain label for every key", () => {
    for (const k of CONDITION_KEYS) expect(CONDITION_LABELS[k], k).toBeTruthy();
  });
});

describe("video wording rule (decided 8 Dec 2026)", () => {
  // The movement test IS recorded and stored. Never claim otherwise, and don't say "filmed".
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const f of readdirSync(dir)) {
      const p = path.join(dir, f);
      if (statSync(p).isDirectory()) { if (f !== "generated") walk(p); } else if (/\.(tsx?|html)$/.test(f)) files.push(p);
    }
  };
  walk(path.resolve(__dirname, "../../src"));
  it.each(files.map((f) => [path.relative(process.cwd(), f), f]))("%s", (_, f) => {
    const text = readFileSync(f, "utf8");
    expect(text).not.toMatch(/no video|video-free|videos? (is|are)n['’]?t (saved|stored|kept)|never (saved|stored)|\bfilmed\b/i);
  });
});

describe("sign-in return path", () => {
  it("only allows a join link", () => {
    expect(safeJoinPath("/join/iron-republic")).toBe("/join/iron-republic");
    expect(safeJoinPath("https://evil.example")).toBeNull();
    expect(safeJoinPath("//evil.example/join/x")).toBeNull();
    expect(safeJoinPath("/gym/members")).toBeNull();
  });
});

it("formats Indian phone numbers", () => expect(formatPhone("+919822041187")).toBe("+91 98220 41187"));
