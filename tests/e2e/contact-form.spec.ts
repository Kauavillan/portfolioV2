import { expect, test, type Page } from "@playwright/test";
import { waitIntroDone } from "./helpers";

// T32 from the visitor's side. The API is mocked: no mail is ever sent, and the
// server-side rules (escaping, limits, rate limit) are covered by the unit tests.

async function fill(page: Page, path = "/") {
  await page.goto(path + "#contact");
  await waitIntroDone(page);
  const form = page.locator("form").first();
  await form.scrollIntoViewIfNeeded();
  await form.getByRole("textbox").nth(0).fill("Hello there");
  await form.getByRole("textbox").nth(1).fill("A message for you.");
  await form.getByRole("textbox").nth(2).fill("me@example.com");
  return form;
}

const status = (page: Page) => page.locator('form [role="status"]').first();

test("success: posts the expected body, shows the message and clears the form", async ({ page }) => {
  let body: Record<string, unknown> = {};
  await page.route("**/api/email", async (route) => {
    body = route.request().postDataJSON();
    await route.fulfill({ status: 200, contentType: "application/json", body: '{"success":true}' });
  });
  const form = await fill(page);
  await form.getByRole("button", { name: "Send" }).click();
  await expect(status(page)).toContainText("Message sent successfully");
  expect(body).toEqual({ subject: "Hello there", message: "A message for you.", contactBackEmail: "me@example.com", website: "" });
  await expect(form.getByRole("textbox").nth(0)).toHaveValue("");
});

for (const [code, expected] of [
  [400, "Please check the form fields."],
  [429, "Too many messages"],
  [500, "There was an error sending the message"],
] as const) {
  test(`a ${code} answer shows a translated message, never the server's text`, async ({ page }) => {
    await page.route("**/api/email", (route) =>
      route.fulfill({ status: code, contentType: "application/json", body: '{"error":"RAW SERVER TEXT"}' })
    );
    const form = await fill(page);
    await form.getByRole("button", { name: "Send" }).click();
    await expect(status(page)).toContainText(expected);
    await expect(page.getByText("RAW SERVER TEXT")).toHaveCount(0);
    // The visitor keeps what they typed.
    await expect(form.getByRole("textbox").nth(1)).toHaveValue("A message for you.");
  });
}

test("a network failure shows the generic error", async ({ page }) => {
  await page.route("**/api/email", (route) => route.abort());
  const form = await fill(page);
  await form.getByRole("button", { name: "Send" }).click();
  await expect(status(page)).toContainText("There was an error sending the message");
});

test("the messages follow the language (pt)", async ({ page }) => {
  await page.route("**/api/email", (route) => route.fulfill({ status: 429, body: "{}" }));
  await page.goto("/pt#contact");
  await waitIntroDone(page);
  const form = page.locator("form").first();
  await form.scrollIntoViewIfNeeded();
  await form.getByRole("textbox").nth(0).fill("Olá");
  await form.getByRole("textbox").nth(1).fill("Uma mensagem.");
  await form.getByRole("button").click();
  await expect(status(page)).toContainText("Muitas mensagens");
});

test("the honeypot is out of reach of people", async ({ page }) => {
  await page.goto("/#contact");
  await waitIntroDone(page);
  const trap = page.locator('form input[name="website"]');
  await expect(trap).toHaveAttribute("tabindex", "-1");
  await expect(trap).toHaveAttribute("autocomplete", "off");
  expect(await trap.evaluate((el) => el.closest("[aria-hidden='true']") !== null)).toBe(true);
  const box = await trap.boundingBox();
  expect(box === null || box.x < 0 || box.width <= 1).toBe(true);
});
