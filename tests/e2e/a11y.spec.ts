import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { waitIntroDone } from "./helpers";

const SERIOUS = ["serious", "critical"];

async function violations(page: Page, include?: string) {
  let builder = new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"]);
  if (include) builder = builder.include(include);
  const { violations } = await builder.analyze();
  return violations
    .filter((v) => SERIOUS.includes(v.impact ?? ""))
    .map((v) => `${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`);
}

async function ready(page: Page, url = "/") {
  await page.goto(url);
  await waitIntroDone(page);
  // Let the reveal and the world settle so axe sees the steady state.
  await page.waitForTimeout(1200);
}

test("home has no serious or critical violations", async ({ page }) => {
  await ready(page);
  expect(await violations(page)).toEqual([]);
});

test("home (pt) has no serious or critical violations", async ({ page }) => {
  await ready(page, "/pt");
  expect(await violations(page)).toEqual([]);
});

test("an open case file has none", async ({ page }) => {
  await page.goto("/#case-qrypt");
  const dialog = page.locator('dialog[data-case="qrypt"]');
  await expect(dialog).toBeVisible();
  expect(await violations(page)).toEqual([]);
});

test("the open sound panel has none", async ({ page }) => {
  await ready(page);
  await page.locator("[data-sound-settings]").click();
  await expect(page.locator("[data-sound-panel]")).toBeVisible();
  expect(await violations(page)).toEqual([]);
});

test("the open mobile menu has none", async ({ page, isMobile }) => {
  test.skip(!isMobile, "the menu overlay only exists below 900 px");
  await ready(page);
  await page.locator("[data-menu-toggle]").click();
  await expect(page.locator("html.nav-open")).toHaveCount(1);
  expect(await violations(page)).toEqual([]);
});

test("the contact form's status is a live region and its fields are labelled", async ({ page }) => {
  await ready(page);
  const form = page.locator("form").first();
  await expect(form.locator('[role="status"][aria-live="polite"]')).toHaveCount(1);
  for (const field of await form.locator("input:not([tabindex='-1']), textarea").all()) {
    const id = await field.getAttribute("id");
    await expect(page.locator(`label[for="${id}"]`)).toHaveCount(1);
  }
});

test("the mobile menu: focus moves in, Esc closes it and gives focus back", async ({ page, isMobile }) => {
  test.skip(!isMobile, "the menu overlay only exists below 900 px");
  await ready(page);
  const toggle = page.locator("[data-menu-toggle]");
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect.poll(() => page.evaluate(() => !!document.activeElement?.closest("nav"))).toBe(true);
  // The page behind is inert while the menu is open.
  expect(await page.locator("main").getAttribute("inert")).not.toBeNull();
  await page.keyboard.press("Escape");
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(toggle).toBeFocused();
});
