import { chromium, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { resolve, sep } from "node:path";
const browser = await chromium.launch({
  channel: process.env.PW_CHANNEL || undefined,
});
const base = "https://demo.invalid/demos/site/";
const root = resolve("dist");
const errors = [];
const page = await browser.newPage({ viewport: { width: 1360, height: 900 } });
page.setDefaultTimeout(6000);
page.on("pageerror", (e) => {
  console.log(e.message);
  errors.push(e.message);
});
await page.route("**/*", async (route) => {
  const request = route.request();
  const url = request.url();
  if (url.startsWith("blob:")) return route.continue();
  if (!url.startsWith(base) || request.method() !== "GET") {
    errors.push(url);
    return route.abort();
  }
  const path = resolve(root, url.slice(base.length) || "index.html");
  if (!path.startsWith(root + sep)) return route.abort();
  try {
    await route.fulfill({ path });
  } catch {
    errors.push(url);
    await route.abort();
  }
});
try {
  await page.goto(base);
  await expect(page.locator(".demo-notice")).toBeVisible();
  await expect(page.locator("main")).toBeVisible();
  await page.getByText("Load balancer", { exact: true }).click();
  await page.getByText("Drain", { exact: true }).first().click();
  await expect(page.locator(".metrics")).toContainText("180 req/s");
  await page.getByRole("navigation").getByText("CRM", { exact: true }).click();
  await page.getByText("Blue Kite", { exact: true }).click();
  await page.getByText("Stage sale").click();
  await page.getByText("Accept batch").click();
  await page.getByRole("navigation").getByText("Attribution").click();
  await expect(page.locator("#journeys")).toContainText("CRM-8");
  await page.getByText("First touch", { exact: true }).click();
  await page.getByRole("navigation").getByText("Security").click();
  await page.getByText("Review", { exact: true }).first().click();
  await page.getByText("Approve action").click();
  await expect(page.locator("table")).toContainText("Isolated");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await expect(page.locator("main")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  await page.getByRole("navigation").getByText("Security").click();
  await expect(page.locator("table")).not.toContainText("Isolated");
  expect(errors).toEqual([]);
  console.log(
    "Browser-only build passed. No remote requests, missing assets or unexpected persistence.",
  );
} finally {
  if (errors.length) console.log(errors.slice(0, 10));
  await browser.close();
}
