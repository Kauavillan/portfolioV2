import { expect, test } from "@playwright/test";

// T34 in miniature (the full audit, with heap and listener counts, is
// `node scripts/perf-audit.mjs --leaks`): rebuilding the world must not stack up
// canvases, WebGL contexts or live GL objects. Flipping prefers-reduced-motion
// makes <WorldCanvas/> tear the world down and build a new one.

test("rebuilding the world 6 times leaves one canvas and a steady GL object count", async ({ page }) => {
  test.setTimeout(240_000); // six world rebuilds, and the rest of the suite is competing for the GPU
  await page.addInitScript(() => {
    const live = new Map<object, Set<object>>();
    (window as unknown as { __live: typeof live }).__live = live;
    const kinds = ["Buffer", "Texture", "Program", "Framebuffer", "Renderbuffer", "VertexArray"];
    for (const proto of [window.WebGLRenderingContext?.prototype, window.WebGL2RenderingContext?.prototype]) {
      if (!proto) continue;
      for (const kind of kinds) {
        const p = proto as unknown as Record<string, (...a: unknown[]) => unknown>;
        const create = p["create" + kind];
        const del = p["delete" + kind];
        if (!create || !del) continue;
        p["create" + kind] = function (this: object, ...a: unknown[]) {
          const o = create.apply(this, a) as object;
          if (o) (live.get(this) ?? live.set(this, new Set()).get(this)!).add(o);
          return o;
        };
        p["delete" + kind] = function (this: object, ...a: unknown[]) {
          live.get(this)?.delete(a[0] as object);
          return del.apply(this, a);
        };
      }
    }
    // A lost context frees its GPU objects by itself: stop counting it (and stop holding it).
    const gc = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const ctx = (gc as any).call(this, type, ...rest);
      if (ctx && /webgl/i.test(type) && !(this as unknown as { __w?: boolean }).__w) {
        (this as unknown as { __w?: boolean }).__w = true;
        (window as unknown as { __contexts: number }).__contexts = ((window as unknown as { __contexts?: number }).__contexts ?? 0) + 1;
        this.addEventListener("webglcontextlost", () => live.delete(ctx), { capture: true });
      }
      return ctx;
    } as typeof gc;
  });

  const count = () =>
    page.evaluate(() => {
      const live = (window as unknown as { __live: Map<{ isContextLost(): boolean }, Set<object>> }).__live;
      let n = 0;
      for (const [ctx, set] of live) if (!ctx.isContextLost()) n += set.size;
      return { objects: n, canvases: document.querySelectorAll("canvas").length };
    });
  const contexts = () => page.evaluate(() => (window as unknown as { __contexts?: number }).__contexts ?? 0);
  const worldReady = () => page.locator("[data-world].is-ready canvas").waitFor({ state: "attached", timeout: 90_000 });

  await page.goto("/#about");
  if (await page.locator("html.no-webgl").count()) test.skip(true, "no WebGL in this environment");
  await worldReady();
  await page.waitForTimeout(1500);
  const baseline = await count();
  expect(baseline.objects).toBeGreaterThan(50);

  for (let i = 1; i <= 6; i++) {
    const before = await contexts();
    await page.emulateMedia({ reducedMotion: i % 2 ? "reduce" : "no-preference" });
    // The old world goes away and a new one is created (a new WebGL context).
    await page.waitForFunction((n) => ((window as unknown as { __contexts?: number }).__contexts ?? 0) > n, before, { timeout: 90_000 });
    await worldReady();
    await page.waitForTimeout(800);
    const now = await count();
    expect(now.canvases, `cycle ${i}`).toBe(1);
    // Two modes (animated / snapshot) differ a little; neither may grow cycle after cycle.
    expect(Math.abs(now.objects - baseline.objects), `cycle ${i}`).toBeLessThanOrEqual(Math.ceil(baseline.objects * 0.1) + 5);
  }
});
