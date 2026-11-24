import { expect, test } from "@playwright/test";
import { waitIntroDone } from "./helpers";

const intro = (page: import("@playwright/test").Page) => page.locator("html.is-intro");

// `waitUntil: "commit"`: the intro lasts ~3.5 s from hydration, and on a loaded machine `load` can
// arrive after it is over. `is-intro` is set by the inline script before the first paint.
test("a fresh visit plays the intro, and the skip button ends it", async ({ page }) => {
  await page.goto("/", { waitUntil: "commit" });
  await expect(intro(page)).toHaveCount(1);
  // `dispatchEvent`, not `click()`: on a fast machine the overlay is already fading
  // (and un-clickable) by the time Playwright's actionability checks pass.
  await page.locator("[data-intro-skip]").dispatchEvent("click");
  await waitIntroDone(page);
  await expect(page.locator("html.is-intro")).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});

test("any key but Tab skips the intro", async ({ page }) => {
  await page.goto("/", { waitUntil: "commit" });
  await expect(intro(page)).toHaveCount(1);
  await page.keyboard.press("Tab"); // moves focus only
  await expect(intro(page)).toHaveCount(1);
  await page.keyboard.press("Enter");
  await waitIntroDone(page);
});

test("a #hash deep link goes straight to the content", async ({ page }) => {
  await page.goto("/#work");
  await expect(page.locator("html.is-intro")).toHaveCount(0);
});

test("the intro finishes on its own", async ({ page }) => {
  await page.goto("/");
  await waitIntroDone(page);
  // Scrolling is back.
  await expect(page.locator("html.scroll-locked")).toHaveCount(0);
});
