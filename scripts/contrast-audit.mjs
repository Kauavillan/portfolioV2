#!/usr/bin/env node
// Contrast audit of the text OVER THE 3D SCENE (T33).
//
// axe checks contrast against CSS colours; here the background is a live WebGL
// canvas that changes with every station. So for each `[data-station]`:
//   1. scroll it to the middle of the viewport and wait for the camera to settle;
//   2. read every visible text element (colour, size, weight, box);
//   3. make all text transparent and take a screenshot: what is left is exactly
//      the pixels behind the text (canvas + scrims + button fills);
//   4. per element, take the WORST background pixel in its box (95th percentile
//      of luminance for light text) and compute the WCAG contrast ratio of the
//      text colour (alpha blended over that pixel). AA: 4.5:1, or 3:1 for large
//      text (≥ 24 px, or ≥ 18.66 px bold).
//
//   pnpm run build && pnpm exec next start -p 3100 &
//   node scripts/contrast-audit.mjs [--url http://localhost:3100] [--path /pt] [--width 390] [--hover-rail] [--app saideira]
//
// `--app <id>` picks that app on the switch of a project that groups several (Magipass + Saideira)
// before auditing, so the sky mood and the text of that app are judged too.
//
// The desktop nav rail rests invisible (opacity 0) and is skipped like any mid-reveal text;
// `--hover-rail` keeps the pointer over it so its labels are judged too. Its labels have no pane,
// only a text-shadow halo, so the halo is the one shadow left on while the text is hidden.
//
// Needs a GPU (default: Metal via Chrome on macOS; PW_GL=swiftshader for software).

import { chromium } from "@playwright/test";
import sharp from "sharp";

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const BASE = opt("url", "http://localhost:3100");
const PATH = opt("path", "/");
const WIDTH = Number(opt("width", 1440));
const HOVER_RAIL = args.includes("--hover-rail");
const APP = opt("app", "");
const HEIGHT = WIDTH < 900 ? 844 : 900;
const GL =
  process.env.PW_GL === "swiftshader"
    ? ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]
    : ["--use-angle=metal", "--disable-gpu-sandbox", "--ignore-gpu-blocklist"];

const lin = (c) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const lum = (r, g, b) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const ratio = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

// Computed colours come back as `rgb(...)`/`rgba(...)`, or as `color(srgb r g b / a)` (0–1
// channels) when the CSS used color-mix(); anything else (oklab, display-p3…) is reported.
const parseColor = (css) => {
  let m = css.match(/^rgba?\(([^)]+)\)/);
  if (m) {
    const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
    return { rgb: p.slice(0, 3), alpha: p.length > 3 ? p[3] : 1 };
  }
  m = css.match(/^color\(srgb ([^)]+)\)/);
  if (m) {
    const p = m[1].split(/[ /]+/).filter(Boolean).map(Number);
    return { rgb: p.slice(0, 3).map((v) => v * 255), alpha: p.length > 3 ? p[3] : 1 };
  }
  return null;
};

const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || undefined, args: GL });
const context = await browser.newContext({
  viewport: { width: WIDTH, height: HEIGHT },
  deviceScaleFactor: 1,
  isMobile: WIDTH < 900,
  hasTouch: WIDTH < 900,
});
const page = await context.newPage();
await page.goto(BASE + PATH + "#about", { waitUntil: "load" }); // a hash: no intro
await page.waitForFunction(() => !!document.querySelector("[data-world].is-ready canvas") || document.documentElement.classList.contains("no-webgl"), undefined, { timeout: 60_000 });
await page.waitForTimeout(2000);
if (APP) {
  // The article's switch comes first in the document (the case files' copies follow it).
  await page.locator(`input[type="radio"][value="${APP}"]`).first().check({ force: true });
  await page.waitForTimeout(800);
}
if (HOVER_RAIL) {
  await page.hover("nav [data-nav]"); // the pointer stays there while the stations scroll past
  await page.waitForTimeout(2500); // the labels' reveal (1.1s + stagger)
}

const stations = await page.evaluate(() => [...document.querySelectorAll("[data-station]")].map((el) => el.getAttribute("data-station")));
const failures = [];
const unreadable = [];
let checked = 0;
const perStation = [];

for (const station of stations) {
  await page.evaluate((s) => {
    const el = document.querySelector(`[data-station="${s}"]`);
    el.scrollIntoView({ block: "center", behavior: "instant" });
  }, station);
  await page.waitForTimeout(3800); // Lenis + camera settle (the rig smooths with a time constant of ~1 s)

  const texts = await page.evaluate(() => {
    const out = [];
    const vw = innerWidth, vh = innerHeight;
    for (const el of document.body.querySelectorAll("*")) {
      if (el.closest("dialog:not([open]), [inert], script, style, svg")) continue;
      const own = [...el.childNodes].filter((n) => n.nodeType === 3 && n.textContent.trim().length > 0);
      if (own.length === 0) continue;
      const cs = getComputedStyle(el);
      if (cs.visibility === "hidden" || cs.display === "none") continue;
      let opacity = 1;
      for (let a = el; a; a = a.parentElement) opacity *= Number(getComputedStyle(a).opacity);
      if (opacity < 0.95) continue; // mid-reveal: judged when it is at rest
      // Union of the text's own ranges (an element may be larger than its text).
      const range = document.createRange();
      range.selectNodeContents(el);
      const r = range.getBoundingClientRect();
      const x0 = Math.max(0, r.left), y0 = Math.max(0, r.top), x1 = Math.min(vw, r.right), y1 = Math.min(vh, r.bottom);
      if (x1 - x0 < 2 || y1 - y0 < 2) continue;
      out.push({
        text: own.map((n) => n.textContent.trim()).join(" ").slice(0, 48),
        tag: el.tagName.toLowerCase() + (el.className && typeof el.className === "string" ? "." + el.className.split(" ")[0].replace(/^.*__/, "") : ""),
        color: cs.color,
        size: parseFloat(cs.fontSize),
        weight: Number(cs.fontWeight),
        decorative: !!el.closest('[aria-hidden="true"]'),
        box: [Math.floor(x0), Math.floor(y0), Math.ceil(x1), Math.ceil(y1)],
      });
    }
    return out;
  });

  await page.addStyleTag({
    content: "*:not(nav [data-nav] span),*::before,*::after{color:transparent!important;-webkit-text-fill-color:transparent!important;text-shadow:none!important;caret-color:transparent!important}"
      + "nav [data-nav] span{color:transparent!important;-webkit-text-fill-color:transparent!important}", // rail labels keep their halo
  }).then(async (handle) => {
    await page.waitForTimeout(150);
    const png = await page.screenshot({ type: "png" });
    await handle.evaluate((n) => n.remove());
    const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    let worst = Infinity;
    let n = 0;
    for (const t of texts) {
      const parsed = parseColor(t.color);
      if (!parsed) {
        unreadable.push({ station, ...t }); // never skip a text silently
        continue;
      }
      const [tr, tg, tb] = parsed.rgb;
      const alpha = parsed.alpha;
      const lums = [];
      for (let y = t.box[1]; y < t.box[3] && y < info.height; y++) {
        for (let x = t.box[0]; x < t.box[2] && x < info.width; x++) {
          const i = (y * info.width + x) * info.channels;
          lums.push([lum(data[i], data[i + 1], data[i + 2]), i]);
        }
      }
      if (lums.length === 0) continue;
      lums.sort((a, b) => a[0] - b[0]);
      const textLight = lum(tr, tg, tb) > 0.4;
      // Worst case for light text = the brightest background; for dark text = the darkest.
      const pick = lums[textLight ? Math.floor(lums.length * 0.95) : Math.floor(lums.length * 0.05)];
      const i = pick[1];
      const bg = [data[i], data[i + 1], data[i + 2]];
      const eff = [tr, tg, tb].map((c, k) => c * alpha + bg[k] * (1 - alpha));
      const cr = ratio(lum(...eff), lum(...bg));
      const large = t.size >= 24 || (t.size >= 18.66 && t.weight >= 700);
      const need = large ? 3 : 4.5;
      checked++;
      n++;
      worst = Math.min(worst, cr / need);
      if (cr < need) failures.push({ station, ...t, ratio: cr, need });
    }
    perStation.push([station, n, worst === Infinity ? "—" : (worst >= 1 ? "ok" : "FAIL")]);
  });
}
await browser.close();

console.log(`\n${PATH} at ${WIDTH}px — ${checked} text elements over ${stations.length} stations\n`);
console.log("| station | texts | result |\n|---|---|---|");
for (const [s, n, r] of perStation) console.log(`| ${s} | ${n} | ${r} |`);
if (unreadable.length) {
  console.log(`\n⚠ ${unreadable.length} text elements NOT judged (colour format not understood):`);
  for (const u of unreadable.slice(0, 10)) console.log(`  ${u.station} ${u.tag} "${u.text}" ${u.color}`);
  process.exitCode = 1;
}
if (failures.length) {
  console.log(`\n${failures.length} below AA:\n`);
  console.log("| station | element | text | size | colour | ratio | needs |\n|---|---|---|---|---|---|---|");
  for (const f of failures.sort((a, b) => a.ratio - b.ratio)) {
    console.log(`| ${f.station} | ${f.tag}${f.decorative ? " (aria-hidden)" : ""} | ${f.text} | ${f.size}px/${f.weight} | ${f.color} | ${f.ratio.toFixed(2)} | ${f.need} |`);
  }
  process.exitCode = 1;
} else {
  console.log("\n✔ every text element meets WCAG AA over the scene");
}
