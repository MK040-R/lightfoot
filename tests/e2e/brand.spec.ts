import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import pg from "pg";

// Each gym's brand up front, Lightfoot underneath; and <slug>.localhost standing in for <slug>.lightfoot.health.

const slug = `e2e-brand-${randomUUID().slice(0, 8)}`;
const port = Number(process.env.PORT ?? 3100);
const onGym = (path: string) => `http://${slug}.localhost:${port}${path}`;

test.beforeAll(async () => {
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  const id = randomUUID();
  await db.query(
    `INSERT INTO gyms (id, name, slug, display_name, brand_color, logo_tone, logo_version, updated_at)
     VALUES ($1, 'Iron Republic Fitness', $2, 'Iron Republic', '#c2410c', 'dark', 1, now())`,
    [id, slug],
  );
  const png = readFileSync("prisma/seed-assets/iron-republic-logo.png");
  await db.query(`INSERT INTO gym_logos (gym_id, data, width, height, updated_at) VALUES ($1, $2, $3, $4, now())`, [id, png, png.readUInt32BE(16), png.readUInt32BE(20)]);
  await db.end();
});

test("the gym's own address opens its branded sign-up, with Lightfoot underneath", async ({ page }) => {
  await page.goto(onGym("/join"));
  await expect(page.getByRole("heading", { name: "Join Iron Republic" })).toBeVisible();
  await expect(page).toHaveTitle("Join · Iron Republic");
  await expect(page.getByRole("link", { name: /Powered by\s*Lightfoot/ })).toBeVisible();
  const bg = await page.locator("body").evaluate((b) => getComputedStyle(b).getPropertyValue("--color-brand-vivid").trim());
  expect(bg).toBe("#c2410c");
});

test("the path link still works and wears the same brand", async ({ page }) => {
  await page.goto(`/check-in/${slug}`);
  await expect(page).toHaveURL(/\/login\?as=member&next=/);
  await expect(page.getByText("Iron Republic Fitness")).toBeVisible();
  await expect(page.getByRole("link", { name: "Join here" })).toHaveAttribute("href", `/join/${slug}`);
});

test("the home-screen app installs under the gym's name and icon", async ({ request }) => {
  // Node doesn't resolve *.localhost the way browsers do, so send the gym's host name as the Host header.
  const headers = { host: `${slug}.localhost:${port}` };
  const manifest = await (await request.get("/manifest.webmanifest", { headers })).json();
  expect(manifest).toMatchObject({ name: "Iron Republic Fitness", short_name: "Iron Republic", theme_color: "#c2410c" });
  for (const icon of manifest.icons) {
    const res = await request.get(icon.src, { headers });
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toBe("image/png");
  }
  expect((await request.get(`/brand/${slug}/logo?v=1`)).status()).toBe(200);
});

test("a browser can't pick another gym's brand by sending the header itself", async ({ request }) => {
  const html = await (await request.get("/login", { headers: { "x-lf-gym": slug } })).text();
  expect(html).toContain("<title>Sign in · Lightfoot</title>");
});
