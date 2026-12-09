/** +919822041187 → 98220 41187. Other numbers are shown as stored. */
export function formatPhone(e164: string): string {
  const m = /^\+91(\d{5})(\d{5})$/.exec(e164);
  return m ? `${m[1]} ${m[2]}` : e164;
}

/** Gym-scoped member ID: prefix "IR" and number 42 → "IR-0042". Five digits once a gym passes 9,999. */
export function memberCode(prefix: string, no: number): string {
  return `${prefix || "LF"}-${String(no).padStart(4, "0")}`;
}
