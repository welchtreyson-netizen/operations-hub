import { test, expect } from "@playwright/test";

test.beforeEach(async ({ page, request }) => {
  const response = await request.post("/api", { data: { action: "reset" } });
  expect(response.ok()).toBeTruthy();
  await page.goto("/");
});
test("local server guards writes and private paths", async ({ request }) => {
  expect(
    (
      await request.post("/api", {
        headers: { origin: "https://example.org" },
        data: { action: "reset" },
      })
    ).status(),
  ).toBe(403);
  expect((await request.get("/.data/local.sqlite")).status()).toBe(404);
  expect((await request.get("/.env")).status()).toBe(404);
  expect(
    (await request.post("/api", { data: { action: "invalid" } })).status(),
  ).toBe(400);
  expect(
    (await request.post("/api", { data: { action: "state" } })).ok(),
  ).toBeTruthy();
});
const phone = async (page) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForSelector("main");
  await page.evaluate(() => document.fonts.ready);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
};
test("correct attribution only after acknowledgement", async ({ page }) => {
  await page.getByText("Import data").click();
  await page.getByText("Stage sample batch").click();
  await page.getByText("Accept batch").click();
  await expect(page.getByRole("status")).toContainText("Confirm");
  await page.getByRole("checkbox").check();
  await page.getByText("Accept batch").click();
  await expect(page.locator("header p")).toContainText("Jun 29");
  await page.getByText("7 days", { exact: true }).click();
  await expect(page.locator(".bars button")).toHaveCount(7);
  await page.locator(".bars button").first().click();
  await expect(page.getByRole("dialog")).toContainText("2026-06-23");
});
test("phone imports, rejection and history", async ({ page }) => {
  await phone(page);
  await page.getByText("Imports", { exact: true }).click();
  await page.getByText("Import JSON").click();
  await page.getByText("Stage batch").click();
  await page.getByText("Reject batch").click();
  await expect(
    page.getByText("Rejected", { exact: true }).first(),
  ).toBeVisible();
  await page.getByText("Overview", { exact: true }).click();
  await expect(page.locator("header p")).toContainText("Jun 28");
});
