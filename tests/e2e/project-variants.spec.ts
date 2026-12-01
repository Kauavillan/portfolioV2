import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { blockWebGL, real, waitIntroDone, watchErrors } from "./helpers";

// Magipass and Saideira share one featured project: one article, one case file and
// one 3D object, with a switch that picks the app. The 3D side is covered by the unit
// tests (`work-region`, `variant-motion`); these are the flows a visitor sees.

const article = (page: Page) => page.locator("#project-magipass");
const articleRadio = (page: Page, name: string) => article(page).getByRole("radio", { name });
const dialog = (page: Page) => page.locator('dialog[data-case="magipass"]');
const dialogRadio = (page: Page, name: string) => dialog(page).getByRole("radio", { name });

async function ready(page: Page, url = "/") {
  await page.goto(url);
  await waitIntroDone(page);
}

test("the Magipass article starts on Magipass and the switch shows Saideira instead, and back", async ({ page }) => {
  await ready(page);
  const heading = article(page).getByRole("heading", { level: 3 });
  await article(page).scrollIntoViewIfNeeded();

  await expect(articleRadio(page, "Magipass")).toBeChecked();
  await expect(heading).toHaveText("Magipass");
  await expect(article(page).getByRole("link", { name: /App Store/ })).toBeVisible();

  await articleRadio(page, "Saideira").check();
  await expect(articleRadio(page, "Saideira")).toBeChecked();
  await expect(heading).toHaveText("Saideira");
  await expect(article(page).locator('[data-open-case="saideira"]')).toBeVisible();
  // Each app shows its own links: Saideira's site and Play Store, and no App Store yet.
  await expect(article(page).getByRole("link", { name: /Website/ })).toHaveAttribute("href", "https://saideiraclube.com.br/");
  await expect(article(page).getByRole("link", { name: /Play Store/ })).toHaveAttribute(
    "href",
    "https://play.google.com/store/apps/details?id=com.prion.saideira",
  );
  await expect(article(page).getByRole("link", { name: /App Store/ })).toBeHidden();

  await articleRadio(page, "Magipass").check();
  await expect(heading).toHaveText("Magipass");
  await expect(article(page).getByRole("link", { name: /App Store/ })).toBeVisible();
});

test("the switch is a real radio group: named, and the arrow keys move it", async ({ page }) => {
  await ready(page);
  await article(page).scrollIntoViewIfNeeded();
  await expect(article(page).getByRole("radiogroup", { name: "Choose which app to show" })).toBeVisible();

  await articleRadio(page, "Magipass").focus();
  await page.keyboard.press("ArrowRight");
  await expect(articleRadio(page, "Saideira")).toBeChecked();
  await expect(article(page).getByRole("heading", { level: 3 })).toHaveText("Saideira");
  await page.keyboard.press("ArrowLeft");
  await expect(articleRadio(page, "Magipass")).toBeChecked();
});

test("the switch is a comfortable target and does not change size when it switches", async ({ page }) => {
  await ready(page);
  await article(page).scrollIntoViewIfNeeded();
  const group = article(page).getByRole("radiogroup");
  // Size and left edge only: the reveal-on-scroll may still be easing the block's top in.
  const size = async () => {
    const { x, width, height } = (await group.boundingBox())!;
    return { x, width, height };
  };
  const before = await size();
  expect(before.height).toBeGreaterThanOrEqual(48);
  await articleRadio(page, "Saideira").check();
  await page.waitForTimeout(600); // longer than the thumb's slide
  expect(await size()).toEqual(before);
});

test("the case file opens on the selected app, and its own switch stays in step with the article", async ({ page }) => {
  await ready(page);
  await article(page).scrollIntoViewIfNeeded();
  await articleRadio(page, "Saideira").check();
  await article(page).locator('[data-open-case="saideira"]').click();

  await expect(dialog(page)).toBeVisible();
  await expect(dialog(page).getByRole("heading", { level: 2 })).toHaveText("Saideira");
  await expect(dialogRadio(page, "Saideira")).toBeChecked();
  await expect.poll(() => page.evaluate(() => location.hash)).toBe("#case-saideira");
  // The dialog is named by the app it shows.
  await expect(dialog(page)).toHaveAccessibleName("Saideira");

  // Switching inside the case file changes what it reads, and the shareable link follows.
  await dialogRadio(page, "Magipass").check();
  await expect(dialog(page).getByRole("heading", { level: 2 })).toHaveText("Magipass");
  await expect(dialog(page)).toHaveAccessibleName("Magipass");
  await expect.poll(() => page.evaluate(() => location.hash)).toBe("#case-magipass");

  // Closing returns focus to a button that is on screen: the article followed the case file.
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toBeHidden();
  await expect(articleRadio(page, "Magipass")).toBeChecked();
  await expect
    .poll(() => page.evaluate(() => document.activeElement?.getAttribute("data-open-case")))
    .toBe("magipass");
});

test("/#case-saideira deep-links the Saideira case file and selects it in the article", async ({ page }) => {
  await page.goto("/#case-saideira");
  await expect(dialog(page)).toBeVisible();
  await expect(dialog(page).getByRole("heading", { level: 2 })).toHaveText("Saideira");
  await expect(dialogRadio(page, "Saideira")).toBeChecked();

  await page.keyboard.press("Escape");
  await expect(articleRadio(page, "Saideira")).toBeChecked();
  await expect(article(page).getByRole("heading", { level: 3 })).toHaveText("Saideira");
});

test("/#case-magipass still opens Magipass's own case file", async ({ page }) => {
  await page.goto("/#case-magipass");
  await expect(dialog(page).getByRole("heading", { level: 2 })).toHaveText("Magipass");
  await expect(dialogRadio(page, "Magipass")).toBeChecked();
});

test("both apps' case files are in the markup, so neither is invisible to search or to scripts-off readers", async ({ page }) => {
  await page.goto("/");
  const text = await dialog(page).evaluate((d) => d.textContent ?? "");
  expect(text).toContain("Three user roles");
  expect(text).toContain("Referral system that grants free months");
  expect(text).toContain("Managing subscriptions and referral discounts");
});

test("the Saideira case file shows its own logo, served as AVIF/WebP", async ({ page }) => {
  await page.goto("/#case-saideira");
  const img = dialog(page).locator("figure img").filter({ visible: true });
  await expect(img).toHaveAttribute("src", /\/img\/projects\/saideira-\d+\.webp$/);
  await expect
    .poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0), { timeout: 30_000 })
    .toBe(true);
  const url = await img.evaluate((el: HTMLImageElement) => el.currentSrc);
  expect(url).toMatch(/\/img\/projects\/saideira-\d+\.(avif|webp)$/);
});

test("in Portuguese the switch and the Saideira text are translated", async ({ page }) => {
  await ready(page, "/pt");
  await article(page).scrollIntoViewIfNeeded();
  await expect(article(page).getByRole("radiogroup", { name: "Escolha qual app exibir" })).toBeVisible();
  await articleRadio(page, "Saideira").check();
  await expect(article(page).getByText("mensalidades grátis quando você indica um amigo")).toBeVisible();
  await article(page).locator('[data-open-case="saideira"]').click();
  await expect(dialog(page).getByText("Sistema de indicação")).toBeVisible();
});

test("without WebGL the switch and the case file work all the same", async ({ page }) => {
  const errors = watchErrors(page);
  await blockWebGL(page);
  await page.goto("/");
  await expect(page.locator("html.no-webgl")).toHaveCount(1, { timeout: 20_000 });
  await waitIntroDone(page);
  await article(page).scrollIntoViewIfNeeded();
  await articleRadio(page, "Saideira").check();
  await expect(article(page).getByRole("heading", { level: 3 })).toHaveText("Saideira");
  await article(page).locator('[data-open-case="saideira"]').click();
  await expect(dialog(page).getByRole("heading", { level: 2 })).toHaveText("Saideira");
  expect(real(errors.list())).toEqual([]);
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("the switch still switches, with no frame loop to drive the 3D object", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto("/#project-magipass");
    await expect(article(page)).toBeAttached();
    await articleRadio(page, "Saideira").check();
    await expect(article(page).getByRole("heading", { level: 3 })).toHaveText("Saideira");
    await articleRadio(page, "Magipass").check();
    await expect(article(page).getByRole("heading", { level: 3 })).toHaveText("Magipass");
    expect(real(errors.list())).toEqual([]);
  });
});

test("the Saideira case file and the article switch have no serious accessibility violations", async ({ page }) => {
  await page.goto("/#case-saideira");
  await expect(dialog(page)).toBeVisible();
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"])
    .analyze();
  expect(
    violations
      .filter((v) => ["serious", "critical"].includes(v.impact ?? ""))
      .map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`),
  ).toEqual([]);
});
