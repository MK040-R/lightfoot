import { MEMBER_PASSWORD_MIN } from "@/lib/auth/phone";

const WORDS = ["lift", "squat", "plank", "lunge", "climb", "sprint", "stretch", "row", "jump", "push"];

/** An easy-to-read password a trainer can say out loud, e.g. "plank-4821". Runs in the browser and on the server. */
export function suggestPassword(): string {
  const r = new Uint32Array(2);
  crypto.getRandomValues(r);
  const p = `${WORDS[r[0]! % WORDS.length]}-${String(r[1]! % 10000).padStart(4, "0")}`;
  return p.padEnd(MEMBER_PASSWORD_MIN, "0");
}
