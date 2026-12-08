import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import pg from "pg";

// The member door, signed out. Creating the login itself needs Supabase Auth, which CI doesn't
// run; the sign-up rules are covered by tests/db/member-door.test.ts.

const slug = `e2e-join-${randomUUID().slice(0, 8)}`;

test.beforeAll(async () => {
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  await db.query(`INSERT INTO gyms (id, name, slug, updated_at) VALUES ($1, 'Iron Republic Fitness', $2, now())`, [randomUUID(), slug]);
  await db.end();
});

test("a gym's QR link opens its sign-up form", async ({ page }) => {
  await page.goto(`/join/${slug}`);
  await expect(page.getByRole("heading", { name: "Join Iron Republic Fitness" })).toBeVisible();
  await expect(page.getByLabel("Your name")).toBeVisible();
  await expect(page.getByLabel("Phone number")).toBeVisible();
  await expect(page.getByLabel("Choose a password")).toBeVisible();
  await page.getByRole("button", { name: "Show password" }).click();
  await expect(page.getByLabel("Choose a password")).toHaveAttribute("type", "text");
  await expect(page.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", `/login?as=member&next=${encodeURIComponent(`/join/${slug}`)}`);
});

test("a wrong gym link shows not found", async ({ page }) => {
  const res = await page.goto("/join/no-such-gym-here");
  expect(res?.status()).toBe(404);
});

test("intake needs a signed-in member", async ({ page }) => {
  await page.goto("/welcome");
  await expect(page).toHaveURL(/\/login\?as=member$/);
});

test("the member app is installable: manifest, icons and service worker are served", async ({ request }) => {
  const manifest = await (await request.get("/manifest.webmanifest")).json();
  expect(manifest).toMatchObject({ name: "Lightfoot", display: "standalone", start_url: expect.stringMatching(/^\/me/) });
  for (const icon of manifest.icons) expect((await request.get(icon.src)).status()).toBe(200);
  expect((await request.get("/sw.js")).status()).toBe(200);
  expect((await request.get("/offline.html")).status()).toBe(200);
});
