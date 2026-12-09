import { z } from "zod";
import { normalizeIndianPhone } from "@/lib/auth/phone";

/**
 * Member identity fields beyond name and phone: date of birth, gender, emergency contact.
 * Shared by the trainer's profile screen and the member's own Me screen. All optional, because
 * imported and walk-in members start without them; a blank field clears the value.
 */
export const GENDERS = [
  { key: "female", label: "Female" },
  { key: "male", label: "Male" },
  { key: "other", label: "Other" },
  { key: "unsaid", label: "Prefer not to say" },
] as const;
export type Gender = (typeof GENDERS)[number]["key"];

export const genderLabel = (g: string | null | undefined) => GENDERS.find((x) => x.key === g)?.label ?? null;

export const RELATIONS = ["Spouse", "Parent", "Child", "Sibling", "Friend", "Other"] as const;

export type Emergency = { name: string; phone: string; relation: string | null };

const blank = (v: unknown) => (typeof v === "string" && v.trim() === "") || v == null;

export function identitySchema(today: string) {
  return z.object({
    dateOfBirth: z.preprocess(
      (v) => (blank(v) ? null : String(v).trim()),
      z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date of birth").nullable(),
    ).refine((d) => d === null || (d <= today && ageOn(d, today) <= 100), "Check the date of birth")
      .refine((d) => d === null || ageOn(d, today) >= 10, "Members must be at least 10 years old"),
    gender: z.preprocess((v) => (blank(v) ? null : v), z.enum(GENDERS.map((g) => g.key) as [Gender, ...Gender[]]).nullable()),
    emergencyName: z.preprocess((v) => (blank(v) ? null : String(v).trim().replace(/\s+/g, " ")), z.string().min(2, "Enter their name").max(80).nullable()),
    emergencyPhone: z.preprocess((v) => (blank(v) ? null : String(v)), z.string().nullable()),
    emergencyRelation: z.preprocess((v) => (blank(v) ? null : String(v).trim()), z.string().max(30).nullable()),
  }).transform((d, c) => {
    let emergency: Emergency | null = null;
    if (d.emergencyName || d.emergencyPhone) {
      const phone = d.emergencyPhone ? normalizeIndianPhone(d.emergencyPhone) : null;
      if (!d.emergencyName) c.addIssue({ code: "custom", path: ["emergencyName"], message: "Enter the emergency contact's name" });
      if (!phone) c.addIssue({ code: "custom", path: ["emergencyPhone"], message: "Enter a 10-digit Indian mobile number" });
      if (d.emergencyName && phone) emergency = { name: d.emergencyName, phone, relation: d.emergencyRelation };
    }
    return { dateOfBirth: d.dateOfBirth, gender: d.gender, emergency };
  });
}

export type IdentityInput = z.input<ReturnType<typeof identitySchema>>;
export type Identity = z.output<ReturnType<typeof identitySchema>>;

/** Whole years between a birth date and a day (both YYYY-MM-DD). */
export function ageOn(dob: string, day: string): number {
  const [by, bm, bd] = dob.split("-").map(Number) as [number, number, number];
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  return y - by - (m < bm || (m === bm && d < bd) ? 1 : 0);
}

/** Read the stored emergency JSON safely (older rows, hand edits). */
export function readEmergency(v: unknown): Emergency | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  if (typeof o.name !== "string" || typeof o.phone !== "string") return null;
  return { name: o.name, phone: o.phone, relation: typeof o.relation === "string" ? o.relation : null };
}
