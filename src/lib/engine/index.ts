import "server-only";
import { createStandInEngine } from "./stand-in";
import type { MovementEngine } from "./types";

export type { MovementEngine } from "./types";

let engine: MovementEngine | undefined;

/** The engine client. ENGINE_MODE=stand-in until the real engine's API exists (E1). */
export function getEngine(): MovementEngine {
  if (engine) return engine;
  const mode = process.env.ENGINE_MODE ?? "stand-in";
  if (mode !== "stand-in") throw new Error(`ENGINE_MODE=${mode} is not implemented yet; the HTTP client lands with E1`);
  engine = createStandInEngine({ baseUrl: process.env.NEXT_PUBLIC_APP_URL });
  return engine;
}
