/**
 * Contract between this app and the movement engine (pgmills/healthmate).
 * docs/IMPLEMENTATION_PLAN.md §4. The app sends only an anonymous member id, never names or phones.
 */
export type TestKind = "angle" | "reps_fixed_time" | "to_failure";

export type CatalogueTest = {
  key: string;
  version: string;
  name: string;
  kind: TestKind;
  cameraView: "front" | "side";
  measures: string[];
  instructions: string;
};

export type StartTestInput = { engineMemberId: string; testKeys: string[]; returnUrl: string };
export type StartTestOutput = { engineSessionId: string; captureUrl: string };

export type TestScore = {
  testKey: string;
  testVersion: string;
  scores: Record<string, number>;
  qualityNotes: string[];
  videoRef?: string;
  skeletonRef?: string;
};

/** Body of the signed results message the engine POSTs to /api/engine/results. */
export type ResultsMessage = {
  engineSessionId: string;
  engineMemberId: string;
  completedAt: string; // ISO 8601
  tests: TestScore[];
  summary?: string;
};

export interface MovementEngine {
  listTests(): Promise<CatalogueTest[]>;
  startTest(input: StartTestInput): Promise<StartTestOutput>;
  getResults(engineSessionId: string): Promise<ResultsMessage | null>;
  videoLink(videoRef: string): Promise<{ url: string; expiresAt: string }>;
  setTrainingOptIn(engineMemberId: string, optIn: boolean): Promise<void>;
  deleteMember(engineMemberId: string): Promise<void>;
}
