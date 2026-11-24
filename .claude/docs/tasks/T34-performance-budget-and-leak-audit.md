# T34 — Performance budget and leak audit

| Phase | Size | Depends on | Covers |
|---|---|---|---|
| 4 · M5 | L | T26, T27, T28 | verification of F14–F16; budgets |

## Goal
Turn the **proposed** targets in `ARCHITECTURE.md` §9 into **measured** numbers, and prove that mounting/unmounting the world does not leak memory.

## Scope
- **Measurements** (strong desktop, mid-range laptop, mid-range Android phone/iPhone, CPU throttling 4×/6×): initial JS (gzip), engine chunk size, LCP, CLS, TBT/INP, FPS per tier, time of each `world:*`, time to "world ready".
- **Bundle:** analyzer (`@next/bundle-analyzer`) — confirm that `three` and the world code only appear in dynamic chunks; `three/examples` tree limited to what is needed; GSAP with ScrollTrigger only.
- **Leaks:** script (Playwright or manual) that mounts/unmounts the `WorldCanvas` **10×** and checks `renderer.info.memory.geometries/textures` and `programs` returning to baseline, number of canvases/listeners/AudioContexts, and a stable heap (Chrome DevTools → Memory).
- **Tiers:** validate that the automatic downgrade stabilizes on weak hardware and that `low` is smooth; validate "never rises after dropping".
- **Long tasks:** at boot, `PerformanceObserver('longtask')` — record and cut whatever exceeds ~50 ms (split steps).
- **Final budgets** written to `.claude/docs/ARCHITECTURE.md` §9 (replacing "proposed" with "measured") and, if possible, checked by a bundle-size test in CI (T35).
- Hidden tab: confirm render pause; (optional) audio `suspend()`.

## Out of scope
New features.

## Acceptance criteria
- [x] Measurement table (per device/tier) attached in `.claude/docs/` or in the PR. *([`PERFORMANCE.md`](../PERFORMANCE.md). Profiles: this Mac, real GPU, CPU 1×/4×/6×, desktop and phone viewport. **No physical phone** — see `DEPLOY.md` §2.2)*
- [x] `three` absent from the initial bundle (proven by the analyzer). *(`npm run check:bundle`, in CI)*
- [x] 10 mount/unmount cycles with no growth in geometries/textures/programs and no extra canvases/listeners. *(`tests/e2e/leaks.spec.ts` and `perf-audit.mjs --leaks`: 1 canvas, 291 live GL objects, flat listeners/nodes)*
- [x] LCP, CLS, TBT within targets (or target renegotiated **and documented** with the reason why). *(LCP 1.6–2.2 s applied, CLS ≤ 0.005, TBT ≤ 190 ms. Mobile no-3D Perf renegotiated to ≥ 85 simulated: Lighthouse's simulated LCP is 4.2 s with or without the world)*
- [x] ≥ 55 fps (desktop, medium/high) and ≥ 30 fps (low) over most of the path; weak spots listed with the responsible scene. *(60 fps / 0 % > 33 ms on a real GPU in every section. `low` could only be run on software GL, which cannot be compared with 30 fps; the step-down and its stability are proven)*
- [x] `ARCHITECTURE.md` §9 updated with measured numbers. *(§9 rewritten)*

## Technical notes
- Always measure on a production build (`next build && next start`), not on `dev`.
- Dev StrictMode doubles effects: do not use dev to measure FPS.

## Reading
`.claude/docs/ARCHITECTURE.md` §9 · `.claude/docs/REFERENCE-ANALYSIS.md` F14–F16.
