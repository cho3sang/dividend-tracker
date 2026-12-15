import { mkdir } from "node:fs/promises";
import { chromium } from "@playwright/test";

// Use a new browser context per shot: never photograph a developer's saved portfolio.
const browser = await chromium.launch();
try {
  await mkdir("docs/images", { recursive: true });
  const scenes = [
    ["overview", "overview", 1366, 900, ".donut .recharts-sector"],
    ["mobile", "overview", 390, 844, ".donut .recharts-sector"],
    ["holdings", "holdings", 1280, 850, "tbody tr"],
    ["calendar", "calendar", 1280, 850, "button.day"],
    ["projections", "projections", 1366, 900, ".line-chart .recharts-line-curve"],
  ];
  for (const [name, page, width, height, ready] of scenes) {
    const tab = await browser.newPage({
      viewport: { width, height },
      locale: "en-CA",
      timezoneId: "America/Toronto",
      reducedMotion: "reduce",
    });
    await tab.goto("http://127.0.0.1:4173/#" + page, { waitUntil: "networkidle" });
    await tab.getByText("Demo portfolio — illustrative sample data").waitFor();
    await tab.locator(ready).first().waitFor({ state: "visible" });
    if (name === "projections") await tab.getByLabel("Use dark mode").click();
    await tab.evaluate(() => document.fonts.ready);
    await tab.screenshot({
      path: "docs/images/" + name + ".png",
      fullPage: name !== "mobile",
      animations: "disabled",
    });
    await tab.close();
  }
} finally {
  await browser.close();
}
