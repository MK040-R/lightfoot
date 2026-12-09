import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import pg from "pg";

// The gym's check-in QR, signed out. Checking in itself needs a signed-in member (Supabase Auth,
// not run in CI); the rules are covered by tests/db/attendance-profile.test.ts.

const slug = `e2e-checkin-${randomUUID().slice(0, 8)}`;

test.beforeAll(async () => {
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  await db.query(`INSERT INTO gyms (id, name, slug, updated_at) VALUES ($1, 'Iron Republic Fitness', $2, now())`, [randomUUID(), slug]);
  await db.end();
});

test("the check-in QR sends a signed-out member to sign in, then back", async ({ page }) => {
  await page.goto(`/check-in/${slug}`);
  await expect(page).toHaveURL(new RegExp(`/login\\?as=member&next=%2Fcheck-in%2F${slug}$|/login\\?as=member&next=/check-in/${slug}$`));
});

test("a wrong check-in link shows not found", async ({ page }) => {
  const res = await page.goto("/check-in/no-such-gym-here");
  expect(res?.status()).toBe(404);
});

test("the check-ins screen needs staff sign-in", async ({ page }) => {
  await page.goto("/gym/members/check-ins");
  await expect(page).toHaveURL(/\/login/);
});
