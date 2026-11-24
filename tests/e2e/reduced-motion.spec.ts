import { expect, test } from "@playwright/test";

test.use({ reducedMotion: "reduce" });

test("reduced motion: no intro, no Lenis, no reveal state", async ({ page }) => {
  await page.goto("/");
  const html = page.locator("html");
  await expect(html).not.toHaveClass(/\bis-intro\b/);
  await expect(html).not.toHaveClass(/\blenis\b/);
  await expect(html).not.toHaveClass(/\bmotion\b/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});

test("reduced motion: the content is all there and scrolls natively", async ({ page }) => {
  await page.goto("/pt");
  for (const id of ["home", "about", "work", "skills", "journey", "contact"]) {
    await expect(page.locator(`#${id}`)).toBeAttached();
  }
  await page.mouse.wheel(0, 1500);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(500);
});

test("reduced motion: sound never turns itself on", async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { __ctx: number }).__ctx = 0;
    const Original = window.AudioContext;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (window as any).AudioContext = function (...args: unknown[]) {
      (window as unknown as { __ctx: number }).__ctx++;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return new (Original as any)(...args);
    };
  });
  await page.goto("/");
  await page.mouse.click(200, 200);
  await page.keyboard.press("ArrowDown");
  await page.waitForTimeout(800);
  expect(await page.evaluate(() => (window as unknown as { __ctx: number }).__ctx)).toBe(0);
});

test("reduced motion: no CSS transition is longer than .2 s on the shell", async ({ page }) => {
  await page.goto("/");
  const slow = await page.evaluate(() => {
    const toMs = (v: string) => v.split(",").map((s) => (s.trim().endsWith("ms") ? parseFloat(s) : parseFloat(s) * 1000));
    const out: string[] = [];
    for (const el of document.querySelectorAll<HTMLElement>("body *")) {
      const cs = getComputedStyle(el);
      const longest = Math.max(0, ...toMs(cs.transitionDuration), ...toMs(cs.animationDuration).map((d) => (cs.animationIterationCount === "infinite" ? 0 : d)));
      if (longest > 200) out.push(`${el.tagName.toLowerCase()}.${String(el.className).split(" ")[0]} ${longest}ms`);
    }
    return out;
  });
  expect(slow).toEqual([]);
});
