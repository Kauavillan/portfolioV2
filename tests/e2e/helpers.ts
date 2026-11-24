import type { ConsoleMessage, Page } from "@playwright/test";

/** Collects `console.error` and uncaught page errors; call `.list()` at the end of a test. */
export function watchErrors(page: Page) {
  const errors: string[] = [];
  const onConsole = (msg: ConsoleMessage) => {
    if (msg.type() === "error") errors.push(`console: ${msg.text()}`);
  };
  page.on("console", onConsole);
  page.on("pageerror", (err) => errors.push(`pageerror: ${err.message}`));
  return { list: () => errors };
}

/** Software GL logs this as an error on a clear-only page too: it is not an app bug (CLAUDE.md). */
export const IGNORED_ERRORS = [/GPU stall due to ReadPixels/i];

export const real = (errors: string[]) => errors.filter((e) => !IGNORED_ERRORS.some((re) => re.test(e)));

/** Waits until the intro is over (or was never going to play). */
export async function waitIntroDone(page: Page) {
  await page.waitForFunction(() => !document.documentElement.classList.contains("is-intro"), undefined, {
    timeout: 20_000,
  });
}

/** Makes `getContext("webgl…")` fail, as on a device without WebGL. */
export async function blockWebGL(page: Page) {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      if (/webgl/i.test(type)) return null;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return (original as any).call(this, type, ...rest);
    } as typeof original;
  });
}
