import { describe, expect, it } from "vitest";
import { signPayload, verifySignature } from "@/lib/engine/signature";
import { createStandInEngine, STAND_IN_CATALOGUE } from "@/lib/engine/stand-in";

describe("results signature", () => {
  const body = JSON.stringify({ engineSessionId: "s1", tests: [] });
  const now = 1_765_000_000;

  it("accepts a correctly signed message", () => {
    expect(verifySignature(body, signPayload(body, "secret", now), "secret", now + 10)).toBe(true);
  });
  it("refuses a wrong secret, a changed body, a missing header and an old message", () => {
    const sig = signPayload(body, "secret", now);
    expect(verifySignature(body, sig, "other", now)).toBe(false);
    expect(verifySignature(body + " ", sig, "secret", now)).toBe(false);
    expect(verifySignature(body, null, "secret", now)).toBe(false);
    expect(verifySignature(body, sig, "secret", now + 301)).toBe(false);
    expect(verifySignature(body, "t=abc,v1=zz", "secret", now)).toBe(false);
  });
});

describe("stand-in engine", () => {
  it("lists the overhead squat, starts a session and returns results for it", async () => {
    const engine = createStandInEngine();
    expect((await engine.listTests()).map((t) => t.key)).toEqual(STAND_IN_CATALOGUE.map((t) => t.key));
    const { engineSessionId, captureUrl } = await engine.startTest({ engineMemberId: "anon-1", testKeys: ["overhead_squat"], returnUrl: "/x" });
    expect(captureUrl).toContain(engineSessionId);
    expect(await engine.getResults(engineSessionId)).toBeNull();
    const r = engine.completeSession(engineSessionId);
    expect(r.engineMemberId).toBe("anon-1");
    expect(r.tests[0]!.testKey).toBe("overhead_squat");
    expect(await engine.getResults(engineSessionId)).toEqual(r);
  });
  it("refuses unknown tests and forgets a deleted member", async () => {
    const engine = createStandInEngine();
    await expect(engine.startTest({ engineMemberId: "a", testKeys: ["nope"], returnUrl: "/" })).rejects.toThrow(/Unknown/);
    const { engineSessionId } = await engine.startTest({ engineMemberId: "a", testKeys: ["overhead_squat"], returnUrl: "/" });
    await engine.deleteMember("a");
    expect(await engine.getResults(engineSessionId)).toBeNull();
  });
});
