import { randomUUID } from "node:crypto";
import type { CatalogueTest, MovementEngine, ResultsMessage } from "./types";

/** The overhead squat is the engine's only test today; it is the first catalogue entry. */
export const STAND_IN_CATALOGUE: CatalogueTest[] = [
  {
    key: "overhead_squat",
    version: "1",
    name: "Overhead squat",
    kind: "angle",
    cameraView: "front",
    measures: ["knee_valgus", "squat_depth", "trunk_lean", "arm_drop"],
    instructions: "Arms straight overhead, feet shoulder-width apart. Squat as low as is comfortable, 5 times.",
  },
];

/**
 * In-memory engine with the real contract, so waves 1 and 2 can be built and tested before
 * pgmills/healthmate exposes its API. Results are deterministic per session id.
 */
export function createStandInEngine(opts: { baseUrl?: string } = {}): MovementEngine & { completeSession(id: string): ResultsMessage } {
  const sessions = new Map<string, { engineMemberId: string; testKeys: string[]; result?: ResultsMessage }>();
  const deleted = new Set<string>();
  const baseUrl = opts.baseUrl ?? "http://localhost:3000";

  return {
    async listTests() {
      return STAND_IN_CATALOGUE;
    },
    async startTest({ engineMemberId, testKeys, returnUrl }) {
      const unknown = testKeys.filter((k) => !STAND_IN_CATALOGUE.some((t) => t.key === k));
      if (unknown.length) throw new Error(`Unknown tests: ${unknown.join(", ")}`);
      const engineSessionId = randomUUID();
      sessions.set(engineSessionId, { engineMemberId, testKeys });
      const captureUrl = `${baseUrl}/stand-in/capture/${engineSessionId}?return=${encodeURIComponent(returnUrl)}`;
      return { engineSessionId, captureUrl };
    },
    completeSession(id) {
      const s = sessions.get(id);
      if (!s) throw new Error("No such session");
      const seed = parseInt(id.replace(/-/g, "").slice(0, 6), 16);
      s.result = {
        engineSessionId: id,
        engineMemberId: s.engineMemberId,
        completedAt: new Date().toISOString(),
        tests: s.testKeys.map((key) => ({
          testKey: key,
          testVersion: "1",
          scores: { knee_valgus_deg: 4 + (seed % 9), squat_depth_deg: 85 + (seed % 30), trunk_lean_deg: 10 + (seed % 15), arm_drop_deg: seed % 20 },
          qualityNotes: [],
          videoRef: `stand-in/${id}/${key}.mp4`,
        })),
        summary: "Stand-in result",
      };
      return s.result;
    },
    async getResults(id) {
      return sessions.get(id)?.result ?? null;
    },
    async videoLink(videoRef) {
      return { url: `${baseUrl}/stand-in/video/${encodeURIComponent(videoRef)}`, expiresAt: new Date(Date.now() + 5 * 60_000).toISOString() };
    },
    async setTrainingOptIn() {},
    async deleteMember(engineMemberId) {
      deleted.add(engineMemberId);
      for (const [id, s] of sessions) if (s.engineMemberId === engineMemberId) sessions.delete(id);
    },
  };
}
