import { describe, expect, it } from "vitest";
import { hasDb, testPrisma } from "../support/db";

describe.skipIf(!hasDb)("row-level security", () => {
  it("is on for every table in the public schema (no policies: the public API reads nothing)", async () => {
    const rows = await testPrisma().$queryRaw<{ tablename: string; rowsecurity: boolean }[]>`
      SELECT tablename, rowsecurity FROM pg_tables WHERE schemaname = 'public'`;
    expect(rows.length).toBeGreaterThan(30);
    expect(rows.filter((r) => !r.rowsecurity).map((r) => r.tablename)).toEqual([]);
  });

  it("has no policies that could open a table to the public API", async () => {
    const policies = await testPrisma().$queryRaw<{ n: bigint }[]>`SELECT count(*) AS n FROM pg_policies WHERE schemaname = 'public'`;
    expect(Number(policies[0]!.n)).toBe(0);
  });
});
