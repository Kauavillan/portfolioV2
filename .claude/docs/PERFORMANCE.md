# Performance, leaks and contrast — measured (T33 · T34)

Everything below was measured on **2026-11-24** on the owner's Mac (Apple GPU, Chrome, headless), against a **production build** (`pnpm run build` + `next start`). Reproduce with the scripts named in each section. Nothing here comes from `next dev`.

> **What this cannot tell you.** Real phones. CPU throttling slows the main thread only; the GPU of a Mac is far faster than a mid-range Android's. The numbers say the *code* is cheap (short tasks, steady memory, no leaks) — they do not say 60 fps on a 2019 phone. That is the T37 preview checklist (`DEPLOY.md`).

## 1. Bundle (`pnpm run check:bundle`, runs in CI)

| What | Size (gzip) | Budget | Notes |
|---|---|---|---|
| Initial JS of `/` and `/pt` | **219.8 KB** (10 files) | 230 KB | what a modern browser downloads; the `noModule` polyfill file is not counted (browsers that support modules skip it) |
| World engine (lazy, after idle) | **164.0 KB** (three 62.6 + engine ≈ 101) | 180 KB | `three` appears in no initial chunk — the script fails the build if it does |
| Audio graph (lazy, on first "sound on") | **2.5 KB** | 10 KB | |
| Bloom (lazy, high tier only) | < 8 KB in a few chunks | — | not requested on low/medium |
| Kill-switch build (`NEXT_PUBLIC_DISABLE_WORLD=1`) | initial 218.3 KB, **0** engine chunks | — | `check-bundle --expect-no-world` passes: the switch really removes three.js |

How the initial bundle went from **290.8 KB** (M4, same method) to **219.8 KB**:

| Change | Effect |
|---|---|
| The contact form's validation (`zod`) was ~227 KB *raw* of the initial JS: `import * as z from "zod/mini"` and even named imports of `zod/mini` defeat tree-shaking in Turbopack and bundle ~50 locale files. Now `validations/emailForm.ts` is loaded with `import()` the first time a form field is focused (a separate async chunk) | **−55 KB gzip** |
| `IconsProvider` imported 25 icons and 17 technology SVGs that nothing drew; now the 8 in use | −17 KB raw |

What is left (raw, from source maps): `next` (React, router, runtime) 428 KB · `gsap` + ScrollTrigger 111 KB · `react-hook-form` 26 KB · `icu-messageformat-parser` 25 KB (next-intl on the client) · `lenis` 18 KB · our own code < 60 KB.

> Earlier milestone notes in `ARCHITECTURE.md` §13 quote 324–331 KB: those figures included the `noModule` polyfill (38.5 KB) and the zod weight above.

## 2. Load and runtime (`node scripts/perf-audit.mjs`)

Real GPU (Metal); CPU throttled through CDP (`4×` ≈ mid-range laptop / phone, `6×` ≈ low-end). First visit, so the intro plays. "World ready" = the canvas gets `is-ready`.

| Profile | FCP = LCP | CLS | TBT | Long tasks (worst) | World ready | Intro over | Tier (dpr) start → end |
|---|---|---|---|---|---|---|---|
| desktop · 1× | 64 ms | 0.000 | 24 ms | 1 (74 ms) | 0.26 s | 3.73 s | medium (1.5) → medium |
| desktop · 4× | 136 ms | 0.000 | 84 ms | 4 (116 ms) | 0.76 s | 4.22 s | medium → medium |
| desktop · 6× | 184 ms | 0.000 | 175 ms | 6 (149 ms) | 1.07 s | 4.54 s | medium → medium |
| phone 390 · 1× | 56 ms | 0.000 | 0 ms | 0 | 0.23 s | 3.68 s | medium → medium |
| phone 390 · 4× | 132 ms | 0.000 | 83 ms | 3 (115 ms) | 0.74 s | 4.19 s | medium → medium |
| phone 390 · 6× | 172 ms | 0.000 | 188 ms | 5 (136 ms) | 1.03 s | 4.50 s | medium → medium |

The first paint is text (the intro line), never the canvas. LCP ≤ 2.5 s ✔, CLS ≤ 0.1 ✔.

**Boot stages** (`world:*` measures, ms) — the work is sliced, nothing is longer than the compile stage:

| Profile | renderer | env. | reflections | core | aperture | artifacts | skills | journey | beacon | rig | quality | compile |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| desktop 1× | 12 | 5 | 22 | 6 | 3 | 8 | 0 | 2 | 1 | 0 | 0 | 70 |
| desktop 4× | 28 | 16 | 51 | 20 | 14 | 28 | 1 | 5 | 4 | 1 | 1 | 114 |
| desktop 6× | 41 | 24 | 64 | 29 | 20 | 44 | 2 | 7 | 6 | 1 | 1 | 154 |
| phone 6× | 38 | 20 | 62 | 30 | 20 | 44 | 2 | 8 | 6 | 1 | 0 | 148 |

Longest task at boot: **149 ms** at 6× (the `compile` stage, one slice; it was ~1–2 s on software GL). It is a single GPU-driver call and cannot be sliced further; under the ~50 ms target on 1× hardware it is 70 ms. Documented, not fixed.

**FPS along the whole scroll path** (home → contact, wheel-driven, every frame recorded): **60 fps, p95 frame 17 ms, 0 % of frames over 33 ms in every section, in every profile above.** The tier never moved, so there was nothing to stabilise.

**Weak hardware, simulated** — software GL (SwiftShader) + 6× CPU: FCP 3.6 s, TBT 2.5 s, the sampler stepped **medium → low** (dpr 1.5 → 1.0) during the run and stayed there; 7–17 fps (software rasterising 3D cannot be judged against the 30 fps target for `low`). What it does prove: the downgrade happens, it settles, it does not oscillate (and `quality.test.ts` proves "never rises after dropping").

## 3. Leaks (`node scripts/perf-audit.mjs --leaks`, and `tests/e2e/leaks.spec.ts` in CI)

The world is torn down and rebuilt 10 times, twice over: by flipping `prefers-reduced-motion` (WorldCanvas rebuilds it in the other mode) and by switching language (the layout remounts). Counted from outside, by wrapping the WebGL API (`create*`/`delete*`) and with CDP (`Memory.getDOMCounters`, forced GC):

| After 10 rebuilds | First rebuild | 10th rebuild |
|---|---|---|
| canvases in the DOM | 1 | 1 |
| WebGL contexts alive (detached canvases + contexts, via `Runtime.queryObjects`) | 1 | 1 |
| live GL objects of the current world | 291 | 291 |
| GL objects the *previous* world left when its context was force-lost | 11 | 11 — a constant: three's own state (4 empty textures, 3 framebuffers, 4 shaders), freed with the context, not growing |
| DOM nodes / JS listeners / `HTMLElement`s | 1240 / 400–410 / 633 | 1240 / 400–410 / 633 |
| JS heap (after GC) | 8.8 MB | 10.1 MB (reduced-motion flips) · 10.3 → 12.4 MB (language switches: Next's client router keeps each RSC payload) |

No growth in geometries, textures, programs, canvases, listeners or nodes. **Hidden tab:** 1860 draw calls/s visible → **0** while hidden → 1860 again on return.

*A note for whoever repeats this:* the first version of these probes "found" a leak that was the probe — holding a context in a `Map`, or leaving a CDP object group open, keeps the canvas alive. Both are released in the script now.

## 4. Lighthouse (`lighthouse@12`, 2026-11-24, production build, mobile = Moto G Power preset)

| | Perf | A11y | Best practices | SEO | FCP | LCP | TBT | CLS |
|---|---|---|---|---|---|---|---|---|
| `/` mobile, **with world** | 83 | 100 | 100 | 100 | 1.1 s | 4.2 s* | 190 ms | 0.005 |
| `/pt` mobile, with world | 84 | 96† | 100 | 100 | 1.1 s | 4.2 s* | 150 ms | 0.005 |
| `/` desktop, with world | 95 | 96† | 100 | 100 | 0.3 s | 0.8 s | 160 ms | 0.001 |
| `/pt` desktop, with world | 99 | 96† | 100 | 100 | 0.3 s | 0.8 s | 20 ms | 0 |
| `/` mobile, **kill switch** | 86 | 100 | 100 | 100 | 1.1 s | 4.2 s* | 30 ms | 0.005 |
| `/pt` mobile, kill switch | 86 | 100 | 100 | 100 | 1.1 s | 4.2 s* | 40 ms | 0.005 |
| `/` desktop, kill switch | 100 | 100 | 100 | 100 | 0.3 s | 0.8 s | 0 | 0 |
| `/` mobile, **applied** throttling (`--throttling-method=devtools`) | 90 | — | — | — | 1.6 s | **1.6 s** | 190 ms | 0.001 |
| `/pt` mobile, applied throttling | 87 | — | — | — | 2.2 s | **2.2 s** | 190 ms | 0 |

\* Lighthouse's *simulated* mobile LCP (Lantern) is 4.2 s on every run, with or without the 3D world, and equals its Time to Interactive: it models the metric from the JS graph, while Chrome *observed* the same paint at 150 ms. With the throttling really applied to the load, LCP is **1.6–2.2 s**, inside the 2.5 s target. So the target stands, measured under applied throttling; the simulated figure is not a regression of this work.
† `color-contrast` on the hero CTA and the "scroll" hint, sampled by Lighthouse **during the intro fade** (the text is mid-fade, so its colour is a blend). At rest they are 7.8:1 and ≥ 5.4:1, and axe, run after the intro, reports none.

Targets (ARCHITECTURE §9): *no-webgl* Perf ≥ 90 → 86 simulated / 87–90 applied (desktop 99–100) — within a few points, renegotiated to "≥ 85 simulated mobile, ≥ 95 desktop", for the reason above. A11y/SEO/BP ≥ 95 ✔ everywhere. *With world* Perf ≥ 70 ✔ (83–84 mobile).

## 5. Contrast of text over the scene (`node scripts/contrast-audit.mjs`, WCAG AA)

axe cannot judge text over a live canvas. For each of the 11 stations (six sections + the five project stations) the script scrolls to it, waits for the camera to settle, hides all text, screenshots, and takes the worst (95th-percentile brightest) background pixel behind every text box.

| Run | Text elements | Result |
|---|---|---|
| `/` · 1440 px | 368 | ✔ all ≥ AA |
| `/pt` · 1440 px | 368 | ✔ |
| `/` · 390 px | 221 | ✔ |
| `/pt` · 390 px | 221 | ✔ |

First run (before the fixes): **80 failures** — 79 labels of the right-hand nav rail (11.5 px, `--faint` / coral index) at 2.99–4.5:1 over the bright stations (sun, yellow/pink project moods), and the "Tools" group heading in Skills (4.2:1). Fixes: the rail now sits on a darkened, blurred pane (`ink` 74 % + `backdrop-filter`), its labels use `--muted`, and the group headings use `--star`.

## 6. Other numbers worth keeping

- Pictures: 37 generated files, 506 KB for *every width and format*; the heaviest single file is 34 KB; `public/img` went from **~18 MB to 506 KB** (the originals live in `assets-src/`, not served). Textures ≤ 200 KB (the one in use is 5.4 KB).
- OG card: 62 KB (budget ~100 KB).
- Unit tests: 109 in 12 files, ~0.3 s. e2e: 61 specs (59 run + 2 phone-only menu specs skipped on desktop) over a desktop and a phone profile.
