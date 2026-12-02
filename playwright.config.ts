import { defineConfig, devices } from "@playwright/test";

// e2e runs against a PRODUCTION build (`pnpm run build` first): `next start` is
// what visitors get, and `next dev` (StrictMode, HMR) would only add noise.
//
//   pnpm run build && pnpm run test:e2e
//
// Env knobs:
//   PW_PORT     port of the server (default 3100)
//   PW_CHANNEL  e.g. `chrome` to use the installed Chrome instead of the
//               Playwright Chromium (handy locally; CI installs Chromium)
//   PW_GL       `metal` → real GPU on a Mac; default is software WebGL (SwiftShader)
//   PW_BASE_URL point at an already running server (skips the webServer)

const port = Number(process.env.PW_PORT ?? 3100);
const baseURL = process.env.PW_BASE_URL ?? `http://localhost:${port}`;

const glArgs =
  process.env.PW_GL === "metal"
    ? ["--use-angle=metal", "--disable-gpu-sandbox"]
    : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"];

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // A single retry: several of these pages boot a WebGL world, and a busy machine can starve one of them.
  retries: 1,
  workers: process.env.CI ? 2 : 4,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL,
    channel: process.env.PW_CHANNEL || undefined,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    launchOptions: { args: glArgs },
  },
  projects: [
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
    },
    {
      name: "mobile",
      // Chromium with a phone viewport and touch (the WebKit/Firefox engines are not covered: see the README).
      use: {
        ...devices["Pixel 7"],
        viewport: { width: 390, height: 844 },
      },
      // The nav/keyboard/case specs are desktop flows; mobile runs the smoke, a11y and fallback ones.
      testMatch: /(smoke|a11y|reduced-motion|no-webgl)\.spec\.ts/,
    },
  ],
  webServer: process.env.PW_BASE_URL
    ? undefined
    : {
        // No `--` before `-p`: pnpm forwards it literally and `next start` would read `-p` as the project dir.
        command: `pnpm run start -p ${port}`,
        url: baseURL,
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
      },
});
