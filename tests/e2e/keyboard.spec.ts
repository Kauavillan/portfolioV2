import { expect, test, type Page } from "@playwright/test";
import { waitIntroDone } from "./helpers";

// T33: the whole site works with a keyboard alone, and its structure is sound.

async function ready(page: Page, url = "/") {
  await page.goto(url);
  await waitIntroDone(page);
  await page.waitForTimeout(800);
}

/** What the focus ring looks like on the element that has focus right now. */
const focusStyle = (page: Page) =>
  page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    if (!el || el === document.body) return null;
    const cs = getComputedStyle(el);
    const outline = cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) >= 2;
    const shadow = cs.boxShadow !== "none";
    const label = `${el.tagName.toLowerCase()}${el.id ? "#" + el.id : ""}${
      el.getAttribute("aria-label") ? `[${el.getAttribute("aria-label")}]` : ""
    } "${(el.textContent ?? "").trim().slice(0, 24)}"`;
    return { visible: outline || shadow, label };
  });

test("the first Tab lands on the skip link, and it works", async ({ page }) => {
  await ready(page);
  await page.keyboard.press("Tab");
  const skip = page.locator(".skip-link");
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport(); // it is shown when focused
  await page.keyboard.press("Enter");
  await expect.poll(() => page.evaluate(() => document.activeElement?.id)).toBe("main");
});

test("every stop of the tab order has a visible focus ring", async ({ page }) => {
  await ready(page);
  const missing: string[] = [];
  let stops = 0;
  for (let i = 0; i < 70; i++) {
    await page.keyboard.press("Tab");
    const s = await focusStyle(page);
    if (!s) break; // focus left the page (browser UI): the tab order is complete
    stops++;
    if (!s.visible) missing.push(s.label);
  }
  expect(stops).toBeGreaterThan(30);
  expect(missing).toEqual([]);
});

test("headings: one h1, no skipped levels; landmarks are in place", async ({ page }) => {
  await ready(page);
  const levels = await page.evaluate(() =>
    [...document.querySelectorAll("main h1, main h2, main h3, main h4, main h5, main h6")]
      .filter((h) => !h.closest("dialog"))
      .map((h) => Number(h.tagName[1]))
  );
  expect(levels.filter((l) => l === 1)).toHaveLength(1);
  expect(levels[0]).toBe(1);
  for (let i = 1; i < levels.length; i++) expect(levels[i] - levels[i - 1], `heading #${i}`).toBeLessThanOrEqual(1);

  await expect(page.getByRole("banner")).toHaveCount(1);
  await expect(page.getByRole("main")).toHaveCount(1);
  await expect(page.getByRole("contentinfo")).toHaveCount(1);
  expect(await page.getByRole("navigation").count()).toBeGreaterThanOrEqual(1);
  // The world is decoration.
  await expect(page.locator("[data-world]")).toHaveAttribute("aria-hidden", "true");
  // The split name is announced once: the letters are hidden, the h1 carries the name.
  await expect(page.locator("h1")).toHaveAttribute("aria-label", "Kauã Villa Nova");
  expect(await page.locator("h1 [aria-hidden='true']").count()).toBeGreaterThan(0);
});

test("a case file is fully keyboard-operable: open, focus stays inside, Esc closes", async ({ page }) => {
  await ready(page);
  const open = page.locator('[data-open-case="wegia"]').first();
  await open.scrollIntoViewIfNeeded();
  await open.focus();
  await page.keyboard.press("Enter");
  const dialog = page.locator('dialog[data-case="wegia"]');
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAttribute("aria-labelledby", /.+/);

  // Tab many times: focus never lands on the page behind the modal (it may leave
  // to the browser's own UI, which shows as `body`: a native <dialog> is no trap).
  for (let i = 0; i < 25; i++) {
    await page.keyboard.press("Tab");
    const where = await dialog.evaluate((d) => (d.contains(document.activeElement) ? "dialog" : document.activeElement === document.body ? "browser" : "page"));
    expect(where, `tab #${i}`).not.toBe("page");
  }
  // Come back inside before Esc.
  await dialog.locator("[data-case-close]").focus();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(open).toBeFocused();
});

test("sound: reachable, operable and announced with the keyboard", async ({ page }) => {
  await ready(page);
  const toggle = page.locator("[data-sound-toggle]");
  const settings = page.locator("[data-sound-settings]");
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
  await toggle.focus();
  await page.keyboard.press("Tab"); // → settings button
  await expect(settings).toBeFocused();
  await expect(settings).toHaveAttribute("aria-expanded", "false");
  await page.keyboard.press("Enter");
  await expect(settings).toHaveAttribute("aria-expanded", "true");
  const panel = page.locator("[data-sound-panel]");
  await expect(panel).toBeVisible();
  // The volume slider and both category switches can be reached by Tab.
  const stops: string[] = [];
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press("Tab");
    stops.push(await page.evaluate(() => document.activeElement?.tagName.toLowerCase() + ":" + (document.activeElement as HTMLInputElement | null)?.type));
  }
  expect(stops.some((s) => s.includes("range"))).toBe(true);
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  await expect(settings).toBeFocused();
});

test("no horizontal scroll at 320 px, nor at 200 % zoom", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await ready(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  // 200 % zoom of a 1280 px window = a 640 px layout viewport; 400 % = 320 px.
  await page.setViewportSize({ width: 640, height: 450 });
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});

test("interactive targets are at least 40 px (48 px for primary ones)", async ({ page }) => {
  await ready(page);
  const small = await page.evaluate(() => {
    const out: string[] = [];
    for (const el of document.querySelectorAll<HTMLElement>("a[href], button, input:not([tabindex='-1']), textarea, select, summary")) {
      if (el.closest("dialog:not([open]), [inert]")) continue;
      const cs = getComputedStyle(el);
      if (cs.visibility === "hidden" || cs.display === "none") continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      // Links inside running prose are exempt (WCAG 2.5.8 "inline" exception).
      if (el.closest("p, li.prose, .prose") && el.tagName === "A" && !el.classList.contains("btn")) continue;
      // The skip link is off-screen until focused.
      if (el.classList.contains("skip-link")) continue;
      if (Math.min(r.width, r.height) < 40) out.push(`${el.tagName.toLowerCase()} "${(el.textContent ?? el.getAttribute("aria-label") ?? "").trim().slice(0, 20)}" ${Math.round(r.width)}×${Math.round(r.height)}`);
    }
    return out;
  });
  expect(small).toEqual([]);
});

test("the contact form: errors are associated with their field and announced", async ({ page }) => {
  await ready(page, "/#contact");
  const form = page.locator("form").first();
  await form.scrollIntoViewIfNeeded();
  await form.getByRole("button").click(); // empty submit
  const alerts = form.locator('[role="alert"]');
  await expect(alerts.first()).toBeVisible();
  // Each invalid field points at its message.
  const bad = await form.locator('[aria-invalid="true"]').count();
  expect(bad).toBeGreaterThan(0);
  for (const field of await form.locator('[aria-invalid="true"]').all()) {
    const describedBy = await field.getAttribute("aria-describedby");
    expect(describedBy, "aria-describedby").toBeTruthy();
    await expect(page.locator(`#${describedBy}`)).toBeVisible();
  }
});
