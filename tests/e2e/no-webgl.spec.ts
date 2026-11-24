import { expect, test } from "@playwright/test";
import { blockWebGL, real, waitIntroDone, watchErrors } from "./helpers";

test("without WebGL the page is a complete, usable site", async ({ page }) => {
  const errors = watchErrors(page);
  await blockWebGL(page);
  await page.goto("/");
  await expect(page.locator("html.no-webgl")).toHaveCount(1, { timeout: 20_000 });
  await waitIntroDone(page);

  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  for (const id of ["about", "work", "skills", "journey", "contact"]) {
    await expect(page.locator(`#${id}`)).toBeAttached();
  }
  // A case file still opens.
  await page.goto("/#case-wegia");
  await expect(page.locator('dialog[data-case="wegia"]')).toBeVisible();
  expect(real(errors.list())).toEqual([]);
});

test("the footer does not claim a live world when there is none", async ({ page }) => {
  await blockWebGL(page);
  await page.goto("/");
  await expect(page.locator("html.no-webgl")).toHaveCount(1, { timeout: 20_000 });
  await expect(page.getByText("World rendered live with three.js.")).toBeHidden();
});
