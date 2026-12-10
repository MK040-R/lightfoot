import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db/client", () => ({ prisma: undefined }));
vi.mock("@/lib/supabase/admin", () => ({ createSupabaseAdminClient: vi.fn() }));

describe("gym web names", () => {
  it("turns a gym name into a safe web name", async () => {
    const { slugify } = await import("@/lib/signup/gym");
    expect(slugify("Iron Republic Gym, Baner!")).toBe("iron-republic-gym-baner");
    expect(slugify("Muscle & Mind")).toBe("muscle-and-mind");
    expect(slugify("Café Fit")).toBe("cafe-fit");
    expect(slugify("Admin")).toBe("admin-gym");
    expect(slugify("!!!")).toBe("gym");
    expect(slugify("a".repeat(60)).length).toBeLessThanOrEqual(40);
  });

  it("picks the first free one", async () => {
    const { freeSlug } = await import("@/lib/signup/gym");
    const db = { gym: { findMany: vi.fn(async () => [{ slug: "flex" }, { slug: "flex-2" }]) } };
    expect(await freeSlug(db as never, "Flex")).toBe("flex-3");
  });
});

describe("reward points to go", () => {
  it("says how many check-ins are left, or nothing when affordable", async () => {
    const { pointsToGo } = await import("@/lib/rewards/service");
    expect(pointsToGo(9, 10)).toBe("1 more check-in");
    expect(pointsToGo(2, 10)).toBe("8 more check-ins");
    expect(pointsToGo(10, 10)).toBeNull();
  });
});
