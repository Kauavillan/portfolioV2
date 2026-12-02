#!/usr/bin/env node
// Performance and leak audit (T34). Drives a PRODUCTION server in Chromium and
// prints markdown tables:
//
//   1. Per profile (desktop GPU, throttled CPU, phone): FCP, LCP, CLS, long
//      tasks / TBT, `world:*` boot stages, time to "world ready", intro length,
//      FPS per section along the scroll path, and the quality tier at the end.
//   2. Leaks: the world is torn down and rebuilt 10× (by flipping
//      prefers-reduced-motion, which makes WorldCanvas rebuild it, and by
//      switching language); live WebGL objects, canvases, listeners and JS heap
//      must not grow.
//   3. A hidden tab must stop drawing.
//
//   pnpm run build && pnpm exec next start -p 3100 &
//   node scripts/perf-audit.mjs [--url http://localhost:3100] [--profile desktop-gpu,mobile-4x] [--leaks] [--hidden]
//
// Env: PW_CHANNEL=chrome (installed Chrome instead of Playwright Chromium),
//      PW_GL=swiftshader (software GL; default is the real GPU via Metal on macOS).
// Numbers from software GL, `next dev` or a busy machine mean nothing for FPS.

import { chromium } from "@playwright/test";

const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};

const BASE = opt("url", "http://localhost:3100");
const GL_ARGS =
  process.env.PW_GL === "swiftshader"
    ? ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]
    : ["--use-angle=metal", "--disable-gpu-sandbox", "--ignore-gpu-blocklist"];

const PROFILES = {
  "desktop-gpu": { viewport: { width: 1440, height: 900 }, dpr: 2, cpu: 1 },
  "desktop-4x": { viewport: { width: 1440, height: 900 }, dpr: 2, cpu: 4 },
  "desktop-6x": { viewport: { width: 1440, height: 900 }, dpr: 2, cpu: 6 },
  "mobile-1x": { viewport: { width: 390, height: 844 }, dpr: 3, cpu: 1, mobile: true },
  "mobile-4x": { viewport: { width: 390, height: 844 }, dpr: 3, cpu: 4, mobile: true },
  "mobile-6x": { viewport: { width: 390, height: 844 }, dpr: 3, cpu: 6, mobile: true },
};

const fmt = (n, d = 0) => (n == null || Number.isNaN(n) ? "—" : n.toFixed(d));
const table = (head, rows) =>
  [`| ${head.join(" | ")} |`, `|${head.map(() => "---").join("|")}|`, ...rows.map((r) => `| ${r.join(" | ")} |`)].join("\n");

async function launch() {
  return chromium.launch({ channel: process.env.PW_CHANNEL || undefined, args: GL_ARGS });
}

async function newPage(browser, profile, init) {
  const context = await browser.newContext({
    viewport: profile.viewport,
    deviceScaleFactor: profile.dpr,
    isMobile: !!profile.mobile,
    hasTouch: !!profile.mobile,
    userAgent: profile.mobile
      ? "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36"
      : undefined,
  });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  if (profile.cpu > 1) await cdp.send("Emulation.setCPUThrottlingRate", { rate: profile.cpu });
  if (init) await page.addInitScript(init);
  return { context, page, cdp };
}

// ── 1. Load metrics + scroll path ───────────────────────────────────────────
const OBSERVERS = () => {
  const p = (window.__perf = { lcp: 0, cls: 0, fcp: 0, long: [], ready: null, introDone: null });
  new PerformanceObserver((l) => {
    for (const e of l.getEntries()) p.lcp = e.startTime;
  }).observe({ type: "largest-contentful-paint", buffered: true });
  new PerformanceObserver((l) => {
    for (const e of l.getEntries()) if (!e.hadRecentInput) p.cls += e.value;
  }).observe({ type: "layout-shift", buffered: true });
  new PerformanceObserver((l) => {
    for (const e of l.getEntries()) if (e.name === "first-contentful-paint") p.fcp = e.startTime;
  }).observe({ type: "paint", buffered: true });
  new PerformanceObserver((l) => {
    for (const e of l.getEntries()) p.long.push({ start: e.startTime, dur: e.duration });
  }).observe({ type: "longtask", buffered: true });
  const watch = () => {
    const html = document.documentElement;
    const world = document.querySelector("[data-world]");
    if (world && world.classList.contains("is-ready") && p.ready == null) p.ready = performance.now();
    if (!html.classList.contains("is-intro") && p.introDone == null && document.readyState !== "loading") p.introDone = performance.now();
  };
  new MutationObserver(watch).observe(document, { attributes: true, subtree: true, attributeFilter: ["class"] });
  document.addEventListener("DOMContentLoaded", watch);
};

async function auditProfile(browser, name) {
  const profile = PROFILES[name];
  const { context, page, cdp } = await newPage(browser, profile, OBSERVERS);
  await page.goto(BASE + "/", { waitUntil: "load" });
  // Let the intro play on its own (this is what a visitor sees), up to 25 s.
  await page.waitForFunction(() => window.__perf.introDone != null, undefined, { timeout: 60_000 }).catch(() => {});
  await page.waitForTimeout(2500);

  const load = await page.evaluate(() => {
    const p = window.__perf;
    const nav = performance.getEntriesByType("navigation")[0];
    const stages = performance
      .getEntriesByType("measure")
      .filter((m) => m.name.startsWith("world:"))
      .map((m) => [m.name.slice(6), m.duration]);
    // TBT: blocking time of long tasks between FCP and 10 s.
    const tbt = p.long.filter((t) => t.start >= p.fcp && t.start < 10_000).reduce((n, t) => n + Math.max(0, t.dur - 50), 0);
    const canvas = document.querySelector("[data-world] canvas");
    const jsBytes = performance
      .getEntriesByType("resource")
      .filter((r) => r.initiatorType === "script" || r.name.endsWith(".js"))
      .reduce((n, r) => n + (r.encodedBodySize || 0), 0);
    return {
      fcp: p.fcp,
      lcp: p.lcp,
      cls: p.cls,
      tbt,
      longTasks: p.long.length,
      worstLong: Math.max(0, ...p.long.map((t) => t.dur)),
      ready: p.ready,
      introDone: p.introDone,
      stages,
      dom: nav.domContentLoadedEventEnd,
      tierDpr: canvas ? canvas.width / window.innerWidth : null,
      jsKB: jsBytes / 1024,
    };
  });

  // Scroll path: wheel the whole page, record every frame with the section it was in.
  await page.evaluate(() => {
    window.__frames = [];
    let last = performance.now();
    const tick = (now) => {
      window.__frames.push([now - last, window.scrollY]);
      last = now;
      window.__raf = requestAnimationFrame(tick);
    };
    window.__raf = requestAnimationFrame(tick);
  });
  const total = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  const step = 40;
  const mid = { x: profile.viewport.width / 2, y: profile.viewport.height / 2 };
  await page.mouse.move(mid.x, mid.y);
  // The smooth scroll (Lenis) moves less than the wheel delta, so loop until the
  // page really reaches the end (never by a fixed event count).
  for (let i = 0; i < 1500; i++) {
    await page.mouse.wheel(0, step);
    await page.waitForTimeout(30);
    if (i % 10 === 9 && (await page.evaluate((t) => window.scrollY >= t - 8, total))) break;
  }
  await page.waitForTimeout(1000);
  const path = await page.evaluate(() => {
    cancelAnimationFrame(window.__raf);
    const tops = [...document.querySelectorAll("[data-section]")].map((el) => ({
      id: el.id,
      top: el.getBoundingClientRect().top + window.scrollY,
    }));
    const buckets = {};
    for (const [dt, y] of window.__frames.slice(30)) {
      const mid = y + innerHeight * 0.45;
      let id = tops[0]?.id ?? "?";
      for (const t of tops) if (t.top <= mid) id = t.id;
      (buckets[id] ??= []).push(dt);
    }
    const out = {};
    for (const [id, dts] of Object.entries(buckets)) {
      const s = [...dts].sort((a, b) => a - b);
      const avg = dts.reduce((n, v) => n + v, 0) / dts.length;
      out[id] = {
        frames: dts.length,
        fps: 1000 / avg,
        p95: s[Math.floor(s.length * 0.95)],
        over33: dts.filter((d) => d > 33.4).length / dts.length,
      };
    }
    const canvas = document.querySelector("[data-world] canvas");
    return { buckets: out, tierDprEnd: canvas ? canvas.width / window.innerWidth : null };
  });
  await cdp.detach().catch(() => {});
  await context.close();
  return { name, profile, load, path };
}

function reportProfiles(results) {
  console.log("\n## Load\n");
  console.log(
    table(
      ["profile", "FCP ms", "LCP ms", "CLS", "TBT ms", "long tasks (worst)", "world ready s", "intro done s", "JS KB transferred (gzip, incl. lazy world)", "tier dpr start→end"],
      results.map((r) => [
        r.name,
        fmt(r.load.fcp),
        fmt(r.load.lcp),
        fmt(r.load.cls, 3),
        fmt(r.load.tbt),
        `${r.load.longTasks} (${fmt(r.load.worstLong)} ms)`,
        fmt(r.load.ready / 1000, 2),
        fmt(r.load.introDone / 1000, 2),
        fmt(r.load.jsKB),
        `${fmt(r.load.tierDpr, 1)} → ${fmt(r.path.tierDprEnd, 1)}`,
      ])
    )
  );
  console.log("\n## `world:*` boot stages (ms)\n");
  const stageNames = [...new Set(results.flatMap((r) => r.load.stages.map(([n]) => n)))];
  console.log(
    table(
      ["profile", ...stageNames],
      results.map((r) => [r.name, ...stageNames.map((n) => fmt(r.load.stages.find(([s]) => s === n)?.[1]))])
    )
  );
  console.log("\n## FPS along the scroll path (avg fps · p95 frame ms · % frames > 33 ms)\n");
  const sections = ["home", "about", "work", "skills", "journey", "contact"];
  console.log(
    table(
      ["profile", ...sections],
      results.map((r) => [
        r.name,
        ...sections.map((s) => {
          const b = r.path.buckets[s];
          return b ? `${fmt(b.fps)} · ${fmt(b.p95)} · ${fmt(b.over33 * 100)}%` : "—";
        }),
      ])
    )
  );
}

// ── 2. Leaks ────────────────────────────────────────────────────────────────
const GL_COUNTERS = () => {
  const KINDS = ["Buffer", "Texture", "Program", "Shader", "Framebuffer", "Renderbuffer", "VertexArray", "Sampler"];
  window.__gl = { contexts: 0, lost: [], live: new Map() };
  const patch = (proto) => {
    if (!proto) return;
    for (const kind of KINDS) {
      const create = proto["create" + kind];
      const del = proto["delete" + kind];
      if (!create || !del) continue;
      proto["create" + kind] = function (...a) {
        const o = create.apply(this, a);
        if (o) (window.__gl.live.get(this) ?? window.__gl.live.set(this, new Set()).get(this)).add(o);
        return o;
      };
      proto["delete" + kind] = function (o) {
        window.__gl.live.get(this)?.delete(o);
        return del.call(this, o);
      };
    }
  };
  patch(window.WebGLRenderingContext?.prototype);
  patch(window.WebGL2RenderingContext?.prototype);
  const getContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
    const ctx = getContext.call(this, type, ...rest);
    if (ctx && /webgl/i.test(type) && !this.__seen) {
      this.__seen = true;
      window.__gl.contexts++;
      // Snapshot what is still allocated the moment the context is force-lost: dispose() must have freed it.
      // (The `hasWebGL()` probe also loses its context; it never creates objects, so it is skipped.)
      this.addEventListener(
        "webglcontextlost",
        () => {
          if (window.__gl.live.has(ctx)) window.__gl.lost.push(window.__gl.live.get(ctx).size);
          // Forget the context: holding it here would itself keep the canvas alive (a leak of the probe, not of the app).
          window.__gl.live.delete(ctx);
        },
        { capture: true }
      );
    }
    return ctx;
  };
  window.__glDump = () =>
    [...window.__gl.live.entries()].map(([ctx, set]) => {
      const kinds = {};
      for (const o of set) kinds[o.constructor.name] = (kinds[o.constructor.name] ?? 0) + 1;
      return { lost: ctx.isContextLost(), live: set.size, kinds };
    });
  // Draw-call counter for the hidden-tab check.
  window.__draws = 0;
  for (const proto of [window.WebGLRenderingContext?.prototype, window.WebGL2RenderingContext?.prototype]) {
    if (!proto) continue;
    for (const fn of ["drawArrays", "drawElements", "drawArraysInstanced", "drawElementsInstanced"]) {
      const orig = proto[fn];
      if (orig) proto[fn] = function (...a) { window.__draws++; return orig.apply(this, a); };
    }
  }
};

async function snapshot(page, cdp) {
  await cdp.send("HeapProfiler.collectGarbage");
  await page.waitForTimeout(300);
  await cdp.send("HeapProfiler.collectGarbage");
  const counters = await cdp.send("Memory.getDOMCounters");
  const metrics = await cdp.send("Performance.getMetrics");
  const heap = metrics.metrics.find((m) => m.name === "JSHeapUsedSize")?.value ?? 0;
  const gl = await page.evaluate(() => {
    // Objects of contexts that were force-lost are gone with the context: count the live world only.
    let live = 0;
    for (const [ctx, set] of window.__gl.live) if (!ctx.isContextLost()) live += set.size;
    return {
      contexts: window.__gl.contexts,
      canvases: document.querySelectorAll("canvas").length,
      live,
      lostSnapshots: [...window.__gl.lost],
    };
  });
  return { heapMB: heap / 1048576, listeners: counters.jsEventListeners, nodes: counters.nodes, ...gl };
}

async function waitReady(page) {
  await page.waitForFunction(() => document.querySelector("[data-world].is-ready") != null && document.querySelector("canvas") != null, undefined, { timeout: 60_000 });
}

async function leaks() {
  const browser = await launch();
  const profile = PROFILES["desktop-gpu"];
  const out = [];
  for (const mode of ["reduced-motion flip", "language switch"]) {
    const { context, page, cdp } = await newPage(browser, profile, GL_COUNTERS);
    await cdp.send("Performance.enable");
    await page.goto(BASE + "/#about", { waitUntil: "load" }); // a hash: no intro
    await waitReady(page);
    await page.waitForTimeout(1500);
    const rows = [["0 (first mount)", await snapshot(page, cdp)]];
    for (let i = 1; i <= 10; i++) {
      const readyBefore = await page.evaluate(() => window.__gl.contexts);
      if (mode === "reduced-motion flip") {
        await page.emulateMedia({ reducedMotion: i % 2 ? "reduce" : "no-preference" });
      } else {
        const active = page.locator('[role="group"] button[aria-current="true"]');
        await active.click();
        await page.locator('[role="group"] button:not([aria-current])').first().click();
        await page.waitForFunction((n) => window.__gl.contexts > n, readyBefore, { timeout: 60_000 });
      }
      await page.waitForFunction((n) => window.__gl.contexts > n, readyBefore, { timeout: 60_000 });
      await waitReady(page);
      await page.waitForTimeout(1200);
      rows.push([String(i), await snapshot(page, cdp)]);
    }
    out.push({ mode, rows });
    await context.close();
  }
  await browser.close();

  for (const { mode, rows } of out) {
    console.log(`\n## Leaks: 10 rebuilds by ${mode}\n`);
    console.log(
      table(
        ["cycle", "contexts created", "canvases in DOM", "live GL objects (current world)", "GL objects left at force-loss (previous world)", "JS listeners", "DOM nodes", "JS heap MB"],
        rows.map(([label, s]) => [label, s.contexts, s.canvases, s.live, s.lostSnapshots.at(-1) ?? "—", s.listeners, s.nodes, fmt(s.heapMB, 1)])
      )
    );
    // Steady state: from the first REBUILD on (the very first mount is a full page load, a rebuild is a client-side one).
    const first = rows[1][1];
    const last = rows.at(-1)[1];
    const lostMax = Math.max(0, ...last.lostSnapshots);
    const verdict = [
      ["canvases", last.canvases <= first.canvases],
      ["live GL objects", last.live <= first.live * 1.05 + 5],
      // three keeps a few objects of its own for the context's lifetime (empty textures, state framebuffers): constant, not growing.
      ["objects left on force-loss (constant, three internals)", lostMax <= 16 && new Set(last.lostSnapshots).size <= 2],
      ["listeners", last.listeners <= first.listeners + 5],
      ["heap", last.heapMB <= first.heapMB * 1.5 + 5],
    ];
    console.log(`\nverdict: ${verdict.map(([n, ok]) => `${ok ? "✔" : "✖"} ${n}`).join(" · ")}`);
  }
}

// ── 3. Hidden tab ───────────────────────────────────────────────────────────
async function hidden() {
  const browser = await launch();
  const { context, page } = await newPage(browser, PROFILES["desktop-gpu"], GL_COUNTERS);
  await page.goto(BASE + "/#about", { waitUntil: "load" });
  await waitReady(page);
  await page.waitForTimeout(1500);
  const count = async (ms) => {
    const a = await page.evaluate(() => window.__draws);
    await page.waitForTimeout(ms);
    return (await page.evaluate(() => window.__draws)) - a;
  };
  const visible = await count(1000);
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await page.waitForTimeout(300);
  const whileHidden = await count(1500);
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => false });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await page.waitForTimeout(300);
  const resumed = await count(1000);
  console.log("\n## Hidden tab\n");
  console.log(table(["state", "draw calls / s"], [["visible", visible], ["hidden", whileHidden / 1.5], ["visible again", resumed]]));
  console.log(`\nverdict: ${whileHidden === 0 ? "✔" : "✖"} no drawing while hidden · ${resumed > 0 ? "✔" : "✖"} resumes`);
  await context.close();
  await browser.close();
}

// ── main ────────────────────────────────────────────────────────────────────
const only = flag("leaks") || flag("hidden") || flag("dump");
if (!only) {
  const names = opt("profile", "desktop-gpu,desktop-4x,mobile-1x,mobile-4x").split(",");
  const browser = await launch();
  const results = [];
  for (const name of names) {
    if (!PROFILES[name]) throw new Error(`unknown profile ${name}`);
    console.error(`… ${name}`);
    results.push(await auditProfile(browser, name));
  }
  await browser.close();
  reportProfiles(results);
}
if (flag("leaks")) await leaks();
if (flag("hidden")) await hidden();
if (flag("dump")) {
  const browser = await launch();
  const { context, page, cdp } = await newPage(browser, PROFILES["desktop-gpu"], GL_COUNTERS);
  await page.goto(BASE + "/#about", { waitUntil: "load" });
  await waitReady(page);
  await page.waitForTimeout(1500);
  for (let i = 1; i <= 3; i++) {
    const before = await page.evaluate(() => window.__gl.contexts);
    await page.emulateMedia({ reducedMotion: i % 2 ? "reduce" : "no-preference" });
    await page.waitForFunction((n) => window.__gl.contexts > n, before, { timeout: 60_000 });
    await waitReady(page);
    await page.waitForTimeout(2500);
  }
  console.log(JSON.stringify(await page.evaluate(() => window.__glDump()), null, 1));
  await cdp.detach().catch(() => {});
  await context.close();
  await browser.close();
}
