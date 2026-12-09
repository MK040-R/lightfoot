/** Where sign-in may send someone back to: only a gym's join or check-in link, never an outside address. */
export function safeJoinPath(next: unknown): string | null {
  return typeof next === "string" && /^\/(join|check-in)\/[a-z0-9-]{1,80}$/.test(next) ? next : null;
}
