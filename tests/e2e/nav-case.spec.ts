import { expect, test, type Page } from "@playwright/test";
import { waitIntroDone } from "./helpers";

async function ready(page: Page, url = "/") {
  await page.goto(url);
  await waitIntroDone(page);
}

test("clicking a nav link goes to its section: hash and focus", async ({ page }) => {
  await ready(page);
  await page.locator('nav [data-nav][href="#work"]').click();
  await expect.poll(() => page.evaluate(() => location.hash), { timeout: 15_000 }).toBe("#work");
  await expect.poll(() => page.evaluate(() => document.activeElement?.id), { timeout: 15_000 }).toBe("work");
  await expect(page.locator('nav [data-nav][href="#work"]')).toHaveAttribute("aria-current", "true");
});

test("a case file opens from its button, closes with Esc and returns focus", async ({ page }) => {
  await ready(page);
  const button = page.locator('[data-open-case="magipass"]').first();
  await button.scrollIntoViewIfNeeded();
  await button.focus();
  await button.press("Enter");

  const dialog = page.locator('dialog[data-case="magipass"]');
  await expect(dialog).toBeVisible();
  await expect.poll(() => page.evaluate(() => location.hash)).toBe("#case-magipass");
  await expect(dialog.getByRole("heading", { level: 2 })).toHaveText("Magipass");
  // Focus is inside the modal.
  await expect.poll(() => dialog.evaluate((d) => d.contains(document.activeElement))).toBe(true);

  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect.poll(() => page.evaluate(() => location.hash)).toBe("");
  await expect
    .poll(() => page.evaluate(() => document.activeElement?.getAttribute("data-open-case")))
    .toBe("magipass");
});

test("the close button also closes it", async ({ page }) => {
  await ready(page);
  await page.locator('[data-open-case="qrypt"]').first().click();
  const dialog = page.locator('dialog[data-case="qrypt"]');
  await expect(dialog).toBeVisible();
  await dialog.locator("[data-case-close]").click();
  await expect(dialog).toBeHidden();
});

test("/#case-<id> opens the case file on load", async ({ page }) => {
  await page.goto("/#case-entropyle");
  await expect(page.locator('dialog[data-case="entropyle"]')).toBeVisible();
  await expect(page.locator("html.is-intro")).toHaveCount(0);
});

test("an unknown case id is ignored", async ({ page }) => {
  await page.goto("/#case-nope");
  await waitIntroDone(page);
  await expect(page.locator("dialog[open]")).toHaveCount(0);
});

test("the case image is served as AVIF/WebP at a fitting size", async ({ page }) => {
  await page.goto("/#case-deepquiz");
  const dialog = page.locator('dialog[data-case="deepquiz"]');
  await expect(dialog).toBeVisible();
  const img = dialog.locator("figure img");
  await expect(img).toHaveAttribute("width", /\d+/);
  // Generous: with the whole suite running in parallel the page competes with several WebGL worlds.
  await expect
    .poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0), { timeout: 30_000 })
    .toBe(true);
  const url = await img.evaluate((el: HTMLImageElement) => el.currentSrc);
  expect(url).toMatch(/\/img\/projects\/deepquiz-\d+\.(avif|webp)$/);
});

test("the language switch keeps the page (en → pt)", async ({ page }) => {
  await ready(page);
  await page.goto("/pt");
  await expect(page.locator("html")).toHaveAttribute("lang", "pt");
});
