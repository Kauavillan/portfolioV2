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

const SWITCH = 'header [role="group"]';
const box = async (page: Page, selector: string) => (await page.locator(selector).first().boundingBox())!;

test("the language switch has a fixed size: hovering or focusing it moves nothing", async ({ page }) => {
  await ready(page, "/#work");
  const watched = [SWITCH, 'header a[href="#contact"]', 'header a[href="#home"]'];
  const before = await Promise.all(watched.map((s) => box(page, s)));

  await page.locator(`${SWITCH} button[lang="pt"]`).hover();
  await page.waitForTimeout(500); // longer than any hover transition
  expect(await Promise.all(watched.map((s) => box(page, s)))).toEqual(before);

  await page.locator(`${SWITCH} button[lang="pt"]`).focus();
  await page.waitForTimeout(500);
  expect(await Promise.all(watched.map((s) => box(page, s)))).toEqual(before);
  // Same height as the CTA it sits next to.
  expect(before[0].height).toBe(before[1].height);
});

test("switching language keeps the route and the hash, there and back", async ({ page }) => {
  await ready(page, "/#work");
  const current = () => page.locator(`${SWITCH} [aria-current="true"]`).getAttribute("lang");
  await expect.poll(current).toBe("en");

  await page.locator(`${SWITCH} button[lang="pt"]`).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "pt", { timeout: 20_000 });
  await expect.poll(() => page.evaluate(() => location.pathname + location.hash)).toBe("/pt#work");
  await expect.poll(current).toBe("pt");

  // pt → en goes through the proxy redirect that drops the hash: it must come back.
  await page.locator(`${SWITCH} button[lang="en"]`).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "en", { timeout: 20_000 });
  await expect.poll(() => page.evaluate(() => location.pathname + location.hash)).toBe("/#work");
  await expect.poll(current).toBe("en");
});

test("switching language from the keyboard keeps the focus on the switch", async ({ page }) => {
  await ready(page, "/pt#skills");
  await page.locator(`${SWITCH} button[lang="en"]`).focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("html")).toHaveAttribute("lang", "en", { timeout: 20_000 });
  await expect
    .poll(() => page.evaluate(() => document.activeElement?.getAttribute("lang") ?? null), { timeout: 10_000 })
    .toBe("en");
  await expect.poll(() => page.evaluate(() => location.hash)).toBe("#skills");
});

test("pressing the language that is already selected does nothing", async ({ page }) => {
  await ready(page, "/#work");
  await page.locator(`${SWITCH} button[lang="en"]`).click();
  await page.waitForTimeout(900); // past the point where a navigation would have fired
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  expect(await page.evaluate(() => location.pathname + location.hash)).toBe("/#work");
});
