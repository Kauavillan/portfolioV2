import { expect, test } from "@playwright/test";
import { real, waitIntroDone, watchErrors } from "./helpers";

for (const [path, lang, titleStart] of [
  ["/", "en", "Kauã Villa Nova — Full Stack Developer"],
  ["/pt", "pt", "Kauã Villa Nova — Desenvolvedor Full Stack"],
] as const) {
  test(`${path} loads with no console errors`, async ({ page }) => {
    const errors = watchErrors(page);
    const response = await page.goto(path);
    expect(response?.status()).toBe(200);
    await expect(page.locator("html")).toHaveAttribute("lang", lang);
    await expect(page).toHaveTitle(titleStart);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(page.locator("main")).toBeVisible();
    await waitIntroDone(page);
    // Give the world a moment to boot (or fall back) and surface any error.
    await page.waitForTimeout(1500);
    expect(real(errors.list())).toEqual([]);
  });
}

test("serves SEO and PWA endpoints", async ({ request }) => {
  for (const url of ["/manifest.webmanifest", "/robots.txt", "/sitemap.xml", "/icon.svg", "/og/en", "/og/pt"]) {
    const res = await request.get(url);
    expect(res.status(), url).toBe(200);
  }
  const sitemap = await (await request.get("/sitemap.xml")).text();
  expect(sitemap).toContain("hreflang=\"pt\"");
  const manifest = await (await request.get("/manifest.webmanifest")).json();
  expect(manifest.display).toBe("standalone");
  for (const icon of manifest.icons) {
    expect((await request.get(icon.src)).status(), icon.src).toBe(200);
  }
});

test("each language has its own canonical, hreflang and Open Graph", async ({ page }) => {
  for (const [path, canonicalEnd, locale] of [
    ["/", "", "en_US"],
    ["/pt", "/pt", "pt_BR"],
  ] as const) {
    await page.goto(path);
    const canonical = await page.locator('link[rel="canonical"]').getAttribute("href");
    expect(canonical?.replace(/\/$/, "").endsWith(canonicalEnd)).toBe(true);
    await expect(page.locator('link[rel="alternate"][hreflang]')).toHaveCount(3);
    await expect(page.locator('meta[property="og:locale"]')).toHaveAttribute("content", locale);
    await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute("content", "summary_large_image");
    const blocks = await page.locator('script[type="application/ld+json"]').allTextContents();
    expect(blocks.map((b) => JSON.parse(b)["@type"])).toEqual(["Person", "ItemList"]);
  }
});
