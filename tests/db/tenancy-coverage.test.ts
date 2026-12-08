import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { GYM_SCOPED_MODELS, SHARED_MODELS } from "@/lib/db/scoped";

/** Every model with a gymId must be fenced; every other model (except Gym) must be declared shared. */
describe("gym fence covers the whole schema", () => {
  const schema = readFileSync("prisma/schema.prisma", "utf8");
  const models = [...schema.matchAll(/^model (\w+) \{([\s\S]*?)^\}/gm)].map(([, name, body]) => ({
    name,
    hasGymId: /^\s+gymId\s/m.test(body),
  }));

  it("finds the models", () => expect(models.length).toBeGreaterThan(30));

  it("every model with gymId is in GYM_SCOPED_MODELS", () => {
    const missing = models.filter((m) => m.hasGymId && !(GYM_SCOPED_MODELS as readonly string[]).includes(m.name));
    expect(missing.map((m) => m.name)).toEqual([]);
  });

  it("every model without gymId is Gym or explicitly shared", () => {
    const unfenced = models.filter((m) => !m.hasGymId && m.name !== "Gym" && !(SHARED_MODELS as readonly string[]).includes(m.name));
    expect(unfenced.map((m) => m.name)).toEqual([]);
  });

  it("GYM_SCOPED_MODELS lists no model that lacks gymId", () => {
    const wrong = GYM_SCOPED_MODELS.filter((n) => !models.find((m) => m.name === n)?.hasGymId);
    expect(wrong).toEqual([]);
  });
});
