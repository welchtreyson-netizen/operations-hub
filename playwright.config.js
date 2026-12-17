import { defineConfig } from "@playwright/test";
const baseURL = "http://127.0.0.1:4313";
export default defineConfig({
  testDir: "tests",
  testMatch: "**/*.spec.js",
  workers: 1,
  use: { baseURL, channel: process.env.PW_CHANNEL || undefined },
  webServer: {
    command: "node server/index.js",
    url: baseURL,
    env: { PORT: "4313", VOLATILE: "1" },
    reuseExistingServer: false,
  },
});
