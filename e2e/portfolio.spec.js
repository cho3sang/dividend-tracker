import { test, expect } from "@playwright/test";
import { Buffer } from "node:buffer";

async function navigate(page, title) {
  const menu = page.getByRole("button", { name: "Navigation", exact: true });
  if (await menu.isVisible()) await menu.click();
  await page.getByRole("link", { name: title, exact: true }).click();
  await expect(page.locator("h1")).toContainText(new RegExp(title, "i"));
}

test("demo loads without API, edits, persists, removes and resets", async ({ page }) => {
  const attempted = [];
  await page.route("**/api/**", (route) => {
    attempted.push(route.request().url());
    return route.abort();
  });
  await page.goto("/");
  await expect(page.getByText("Demo portfolio — illustrative sample data")).toBeVisible();
  await expect(page.locator(".donut .recharts-sector").first()).toBeVisible();
  const metrics = page.locator("dl.metrics");
  const initial = await metrics.innerText();
  const originalValue = await metrics.locator("dd").first().textContent();
  await page.getByRole("button", { name: "By holding" }).click();
  await expect(page.getByText(/Estimated annual payouts/)).toBeVisible();
  await page.getByLabel("Edit RY.TO").click();
  await page.getByLabel("Shares owned").fill("77.25");
  await page.getByText("Save changes").click();
  await expect(metrics.locator("dd").first()).not.toHaveText(originalValue);
  await page.reload();
  await expect(page.getByText("77.25", { exact: true })).toBeAttached();
  await page.getByRole("button", { name: "Add holding" }).click();
  await page.getByLabel("Sample security").selectOption("PFE");
  await page.getByRole("dialog").getByRole("button", { name: "Add holding" }).click();
  await navigate(page, "Holdings");
  const table = page.locator(".table-scroll");
  expect(await table.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await page.getByLabel("Search holdings").fill("pfizer");
  await page.getByLabel("Remove PFE").click();
  await page.getByText("Cancel").click();
  await page.getByLabel("Remove PFE").click();
  await page.getByRole("button", { name: "Remove holding", exact: true }).click();
  await expect(page.getByText("No matching holdings.")).toBeVisible();
  await navigate(page, "Settings");
  await page.getByRole("button", { name: "Reset demo portfolio" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Reset demo portfolio" }).click();
  await navigate(page, "Overview");
  expect(await metrics.innerText()).toBe(initial);
  expect(attempted).toEqual([]);
});

test("calendar navigation, hypothetical growth and accessible theme persist", async ({ page }) => {
  await page.goto("/#calendar");
  await page.getByRole("button", { name: "Next month" }).click();
  await expect(page.getByText("January 2027")).toBeVisible();
  await expect(page.getByText("No reported dates for this month.")).toBeVisible();
  await page.getByRole("button", { name: "Previous month" }).click();
  await page.locator("button.day").first().click();
  await expect(page.getByText("Show full month")).toBeVisible();
  await navigate(page, "Projections");
  const result = page.locator(".projection-metrics dd").first();
  const before = await result.innerText();
  await page.getByRole("spinbutton", { name: "Monthly contribution" }).fill("500");
  await expect(result).not.toHaveText(before);
  await page.getByLabel("Reinvest dividends (DRIP)").uncheck();
  await expect(page.getByText("Reinvested dividends").locator("..")).toContainText("$0.00");
  await page.getByLabel("Use dark mode").click();
  await page.reload();
  await expect(page.getByLabel("Use light mode")).toBeVisible();
  await expect(page.locator(".line-chart svg").first()).toBeVisible();
  expect(await page.evaluate(() => document.body.scrollWidth <= innerWidth)).toBe(true);
});

test("manual entry survives navigation, a cancelled clear and a reload without Flask", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Portfolio", { exact: true }).selectOption("personal");
  await page.getByText("Add holding", { exact: true }).click();
  const editor = page.getByRole("dialog");
  await editor.getByLabel("Ticker symbol").fill("abc");
  await editor.getByLabel("Shares owned").fill("2.5");
  await editor.getByLabel("Currency").selectOption("CAD");
  await editor.getByLabel("Current price").fill("40");
  await editor.getByLabel("Annual dividend / share").fill("2.00");
  await editor.getByLabel("Apr").check();
  await editor.getByRole("button", { name: "Add holding" }).click();
  await expect(page.locator(".metrics")).toContainText("$100.00");
  await expect(page.locator(".metrics")).toContainText("5.00%");
  await navigate(page, "Settings");
  await page.getByText("Clear my portfolio", { exact: true }).click();
  await page.keyboard.press("Escape");
  await expect(editor).not.toBeVisible();
  await page.reload();
  await navigate(page, "Overview");
  await expect(page.locator(".metrics")).toContainText("$5.00");
  await expect(page.locator(".metrics")).toContainText("$0.42");
  await expect(page.getByLabel("Edit ABC")).toBeAttached();
});

test("a guest can preview a CSV, convert USD and keep the demo separate", async ({ page }) => {
  await page.goto("/#holdings");
  await page.getByLabel("Portfolio", { exact: true }).selectOption("personal");
  await page.getByText("Import", { exact: true }).click();
  await page.getByLabel("CSV file").setInputFiles({
    name: "sample.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      "symbol,shares,currency,price,dividendRate,months\nABC,2,USD,50,2,3|6|9|12\nXYZ,5,CAD,5,0.2,1",
    ),
  });
  await page.getByText("Import 2 holdings").click();
  await expect(page.getByText(/Separate USD subtotal/)).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export" }).click();
  expect((await download).suggestedFilename()).toBe("portfolio-holdings.csv");
  await navigate(page, "Settings");
  await page.getByLabel("Canadian dollars per US dollar").fill("1.25");
  await page.getByText("Save rate").click();
  await navigate(page, "Overview");
  await expect(page.locator(".metrics")).toContainText("$150.00");
  await expect(page.locator(".metrics")).toContainText("4.00%");
  await page.getByLabel("Portfolio", { exact: true }).selectOption("demo");
  await expect(page.getByText("Royal Bank of Canada")).toBeVisible();
  await page.getByLabel("Portfolio", { exact: true }).selectOption("personal");
  await expect(page.locator(".metrics")).toContainText("$150.00");
});
