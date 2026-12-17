import { test, expect } from "@playwright/test";
test.beforeEach(async ({ page, request }) => {
  await request.post("/api", { data: { action: "reset" } });
  await page.goto("/");
});
test("agent hub tracks a simulated incident and persists its decision", async ({
  page,
}) => {
  await page.getByRole("navigation").getByText("Security").click();
  await page.getByText("Simulate alert").click();
  await page.getByRole("navigation").getByText("Agent hub").click();
  await page.getByText("Run all checks").click();
  await page
    .locator(".finding")
    .filter({ hasText: "Studio 01" })
    .getByText("Review")
    .click();
  await page.getByText("Approve action").click();
  await page.reload();
  await page.getByRole("navigation").getByText("Security").click();
  await expect(
    page.locator("tr").filter({ hasText: "Studio 01" }),
  ).toContainText("Isolated");
  await page.getByRole("navigation").getByText("Activity").click();
  await expect(page.locator(".events")).toContainText("Approved · Studio 01");
});
test("a tracked mobile deal enters attribution through Imports", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const nav = page.getByRole("navigation");
  await nav.getByText("CRM").click();
  await page.getByText("New deal", { exact: true }).click();
  await page.getByLabel("Company").fill("Cedar & Fern");
  await page.getByLabel("Deal value").fill("315.25");
  await page.getByLabel("Campaign").fill("Tidepool");
  await page.getByText("Create deal").click();
  await page.getByRole("button", { name: /Cedar & Fern/ }).click();
  await page.getByLabel("Deal stage").selectOption("Proposal");
  await page.getByText("Save changes").click();
  await page.getByRole("button", { name: /Cedar & Fern/ }).click();
  await page.getByText("Log simulated visit").click();
  await page.getByLabel("Visit channel").selectOption("Direct");
  await page.getByText("Record visit").click();
  await expect(page.locator(".steps")).toContainText("Direct");
  await page.getByText("Stage sale").click();
  await page.getByText("Accept batch").click();
  await nav.getByText("Attribution").click();
  await page.getByText("Linear", { exact: true }).click();
  await expect(page.locator("table")).toContainText("Tidepool");
  await expect(page.locator("#journeys")).toContainText("$315.25");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
});
test("traffic fails over and rejects requests above capacity", async ({
  page,
}) => {
  await page.getByText("Load balancer", { exact: true }).click();
  await page.getByText("Drain", { exact: true }).first().click();
  await expect(page.locator(".metrics")).toContainText("180 req/s");
  await page.getByText("Restore", { exact: true }).click();
 await expect(page.locator('.machine').first()).toContainText('Online')
  await page.getByLabel("Routing policy").selectOption("Round robin");
  await page.getByLabel("Requests per second").fill("400");
  await page.getByText("Route traffic").click();
  await expect(page.locator(".util b")).toHaveText(Array(4).fill("100 req/s"));
  await page.getByText("Take offline").first().click();
  await expect(page.locator(".machine").first()).toContainText("Offline");
});
