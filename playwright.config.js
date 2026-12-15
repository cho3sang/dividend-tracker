import { defineConfig } from "@playwright/test";
import process from "node:process";

// The same isolated sample-data journeys can verify an already published build.
const deployedURL = process.env.PLAYWRIGHT_BASE_URL;
const localURL = "http://127.0.0.1:4181";

export default defineConfig({
  testDir: "./e2e",
  use: { baseURL: deployedURL || localURL, timezoneId: "America/Toronto", trace: "retain-on-failure" },
  webServer: deployedURL ? undefined : {
    command: "npm run preview -- --host 127.0.0.1 --port 4181 --strictPort",
    url: localURL,
  },
  projects: [
    { name: "desktop", use: { viewport: { width: 1280, height: 960 } } },
    { name: "mobile", use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
  ],
});
