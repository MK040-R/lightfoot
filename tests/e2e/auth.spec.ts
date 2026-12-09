import { expect, test } from "@playwright/test";

// Signed-out behaviour. Signed-in journeys arrive with wave 1, against a local Supabase.

test("signed-out visitors land on the sign-in page", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
});

test("staff and member areas redirect to sign-in", async ({ page }) => {
  await page.goto("/gym/members");
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/me");
  await expect(page).toHaveURL(/\/login\?as=member$/);
});

test("member sign-in asks for phone and password; staff sign-in for email and password", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByLabel("Phone number")).toBeVisible();
  await expect(page.getByLabel("Password")).toBeVisible();
  await page.getByRole("tab", { name: "Gym staff" }).click();
  await expect(page.getByLabel("Email")).toBeVisible();
  await expect(page.getByLabel("Phone number")).toHaveCount(0);
});

test("the staff tab can be opened directly", async ({ page }) => {
  await page.goto("/login?as=staff");
  await expect(page.getByRole("tab", { name: "Gym staff" })).toHaveAttribute("aria-selected", "true");
});

test("sales pages and the member pay page need a sign-in; the memberships cron needs its secret", async ({ page, request }) => {
  await page.goto("/gym/sales");
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/me/pay");
  await expect(page).toHaveURL(/\/login\?as=member$/);
  expect((await request.get("/api/cron/memberships")).status()).toBe(401);
  expect((await request.get("/api/cron/memberships", { headers: { authorization: "Bearer wrong" } })).status()).toBe(401);
});
