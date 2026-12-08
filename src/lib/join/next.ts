/** Where sign-in may send someone back to: only a gym's join link, never an outside address. */
export function safeJoinPath(next: unknown): string | null {
  return typeof next === "string" && /^\/join\/[a-z0-9-]{1,80}$/.test(next) ? next : null;
}
