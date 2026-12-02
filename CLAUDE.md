# CLAUDE.md

Guide for Claude Code (and for anyone) working in this repository. Read it in full before touching code.

## What this project is

Personal portfolio of **Kauã Villa Nova**, bilingual (pt/en), built with **Next.js 16 (App Router)**.

The `v3` branch is being migrated from a classic 2D sections site to an **explorable 3D portfolio**: scrolling flies the camera through a three.js world, with a HUD, a cinematic intro, procedural audio and per-project "case files" — the same system as the reference site <https://2k-aakaash.vercel.app>.

> **Status (2026-11-24): all five milestones are implemented — M1 (T01–T14, the 2D shell), M2 (T15–T20, the 3D vertical slice), M3 (T21–T26, the full world), M4 (T27–T29, intro and sound) and M5 (T30–T36, release engineering).** What is left is **T37 — publishing**, which needs the owner's accounts, secrets and real devices: it is prepared in [`.claude/docs/DEPLOY.md`](.claude/docs/DEPLOY.md) (env vars, real-device checklist, smoke test, rollback). The site is complete without 3D (it is also the `no-webgl` fallback); on top of it a lazy three.js world renders six scenes — a plasma-star **home**, an iris-and-lens **about**, five procedural project **artifacts** along a dashed line (**work**), a **skills** constellation the chips light up, a **journey** helix with a comet and a contact **portal** — with the camera flying between them as you scroll. Project objects respond to hover and click/tap (they open the case file), bloom loads on demand on the high tier only, a first visit opens with a **cinematic intro**, and a bottom-right **sound control** turns on procedural, spatial audio (off by default; the audio graph is a lazy chunk). M5 added per-language SEO/PWA (OG card, JSON-LD, manifest, sitemap), pre-optimised AVIF/WebP images, a hardened contact API, a measured accessibility/performance/leak audit (`.claude/docs/PERFORMANCE.md`), Vitest + Playwright + GitHub Actions, and the removal of the legacy code. Some content is still `TODO(content)` placeholders — see `.claude/docs/CONTENT.md` §7.

## Documentation (read in whatever order you need)

| File | Purpose |
|---|---|
| [`.claude/docs/TASKS.md`](.claude/docs/TASKS.md) | **Backlog** (37 tasks, 5 milestones, dependencies, DoD, results per acceptance criterion). Start here |
| [`.claude/docs/tasks/T*.md`](.claude/docs/tasks/) | One task = one file (goal, scope, acceptance criteria, notes) |
| [`.claude/docs/REFERENCE-ANALYSIS.md`](.claude/docs/REFERENCE-ANALYSIS.md) | Functional spec of the reference: 37 features `F01`–`F37` with measured parameters |
| [`.claude/docs/ARCHITECTURE.md`](.claude/docs/ARCHITECTURE.md) | Target architecture in Next, contracts, ADRs, budgets, fallbacks |
| [`.claude/docs/GAP-ANALYSIS.md`](.claude/docs/GAP-ANALYSIS.md) | Where the project started; the pre-existing problems P1–P8 (all resolved) |
| [`.claude/docs/PERFORMANCE.md`](.claude/docs/PERFORMANCE.md) | **Measured** bundle, load, FPS, leaks, Lighthouse and contrast numbers (T33/T34) |
| [`.claude/docs/DEPLOY.md`](.claude/docs/DEPLOY.md) | Deploy, rollout and rollback (T37) |
| [`.claude/docs/CONTENT.md`](.claude/docs/CONTENT.md) | Content that depends on the owner: pending decisions, checklists, data model |

## Stack

| | Current | Notes |
|---|---|---|
| Package manager | ✅ **pnpm 11** (pinned by `packageManager` in `package.json`; `pnpm-lock.yaml`; overrides and the dependency build-script allowlist in `pnpm-workspace.yaml`). Moved from npm on 2026-12-01 | npm |
| Framework | Next 16.1.1 (lockfile), React 19.2 | same |
| i18n | `next-intl` 4 (`en` default, `pt`, `as-needed` prefix, `src/proxy.ts`) | same |
| Styling | ✅ SCSS Modules + CSS custom properties (`_tokens.scss`); Unbounded/Manrope/JetBrains Mono via `next/font/google` | same |
| Animation | ✅ `gsap` + ScrollTrigger (reveals, intro). `motion`/`framer-motion` were removed in T36 | same |
| Scroll | ✅ `lenis` driven by the GSAP ticker | same |
| 3D / audio | ✅ `three@0.187.0`, imperative, lazy (`src/world`, 164 KB gzip in two chunks — three 63 + engine 101 — loaded after idle; bloom adds < 8 KB gzip in a few more chunks, high tier only); audio is plain WebAudio, procedural, no files: a small engine in the initial bundle + a 2.5 KB gzip graph chunk loaded on first enable | `three` (imperative, lazy) / plain WebAudio |
| State | `zustand`: `useUiStore` (menu, case, scroll locks, intro, world status) | `zustand` (UI + scroll locks) |
| Contact | `react-hook-form` + `zod/mini` (loaded on first focus) → `/api/email` (nodemailer/SMTP): escaped, validated on both sides, honeypot, per-IP rate limit (T32) | same |
| Tests / CI | ✅ Vitest (unit) + Playwright & axe (e2e, against a production build) + GitHub Actions (T35) | — |
| Images | ✅ originals in `assets-src/`, AVIF + WebP variants generated into `public/img` by `pnpm run optimize:images`, drawn with `<picture>` (T31) | — |

## Commands

```bash
pnpm run dev            # next dev --turbopack  → http://localhost:3000 (pt at /pt)
pnpm run build          # production build
pnpm run lint           # eslint .
pnpm run typecheck      # tsc --noEmit
pnpm test               # vitest run — unit tests (~0.3 s): pure logic, the contact API with a mocked transport, i18n parity, image budgets
pnpm run test:e2e       # playwright against `next start` on :3100 — build first (PW_CHANNEL=chrome, PW_GL=metal: see README)
pnpm run check:i18n     # en/pt parity + data↔translations coverage; lists pending TODO(content)
pnpm run check:bundle   # after a build: initial JS ≤ 230 KB gzip; three/audio graph only in lazy chunks
pnpm run optimize:images   # assets-src/ → public/img/** + src/data/project-images.ts
pnpm run generate:icons    # SVG mark → apple-icon.png + public/pwa/*.png
node scripts/perf-audit.mjs [--leaks] [--hidden]   # load metrics, FPS per section, 10-rebuild leak check, hidden tab
node scripts/contrast-audit.mjs [--path /pt] [--width 390] [--hover-rail]   # WCAG contrast of text over the live scene (--hover-rail: also the desktop nav rail, whose labels show only on hover)
```

**Kill switch:** build with `NEXT_PUBLIC_DISABLE_WORLD=1` to ship without 3D — the engine is not even emitted (the page behaves as `no-webgl`); verify with `node scripts/check-bundle.mjs --expect-no-world`. Remove the variable to turn it back on.

**Baseline (green at the end of M5, 2026-11-24, on npm):** `npm ci`, `lint` (0 problems), `typecheck`, `test` (120), `check:i18n`, `build`, `check:bundle` and the Playwright suite pass; `node_modules/next` matches the lockfile (16.1.1); `/en` and `/pt` are prerendered (`● SSG`). Initial JS is **219.6 KB gzip** (the budget is 230). CI is written (`.github/workflows/ci.yml`) but has not run yet: nothing has been pushed.

**Re-verified on pnpm (2026-12-01):** `pnpm install --frozen-lockfile`, `lint` (0 problems), `typecheck`, `test` (160), `check:i18n`, `build` and `check:bundle` (initial JS 220.7 KB gzip, lazy world 166.2 KB) pass on the same resolved versions as the old `package-lock.json` (next 16.1.1, typescript 5.8.3, eslint 9.29.0, sharp 0.35.5). The only dependency difference: npm's `optional`/`peer` `@swc/helpers@0.5.24` workaround (T01) has no pnpm counterpart.

Verification history lives in `.claude/docs/PERFORMANCE.md` (M5: production build, real GPU, CPU throttled 4×/6×, desktop and phone viewports, both languages) and in the M1–M4 notes of `ARCHITECTURE.md` §13.

## Structure

`src/app/[locale]/{layout,page}.tsx` (per-locale metadata + viewport in the layout), `src/app/{manifest,robots,sitemap}.ts`, `src/app/{icon.svg,apple-icon.png}`, `src/app/og/[locale]/route.tsx` (the Open Graph card, prerendered; excluded from the proxy matcher), `src/app/api/email/route.ts`, `src/components/{shell,sections,case,items,sound}` (`shell/JsonLd`, `items/Picture`, `items/{VariantSwitch,AppPanels}`, `sound/SoundControl`), `src/controllers` (`ScrollProvider`, `AnchorController`, `RevealController`, `Intro`, `SoundProvider`, `WorldCanvas`), `src/data` (typed content: projects, skills, milestones, world, profile; `project-images.ts` is **generated**), `src/lib` (`contract.ts` and pure logic: `active-section`, `section-tracker`, `motion`, `pre-hydration`, `intro`, `storage`, `site`, `email`, `rate-limit`, `json-ld`, `picture`, `language-switch`), `src/stores` (`useUiStore`), `src/hooks` (`useActiveSection`), `src/providers` (`IconsProvider`), `src/i18n`, `src/styles` (`_tokens`, `_mixins`, `_base`, `_world`, `_lenis`, `_reveal` + `*.module.scss`), `src/utils`, `src/validations` (`emailForm`: shared by the form and the route), `scripts/` (`check-i18n`, `check-bundle`, `optimize-images`, `generate-icons`, `perf-audit`, `contrast-audit`), `tests/unit` (Vitest) and `tests/e2e` (Playwright), `assets-src/` (image originals, never served), `.github/workflows/ci.yml`. `src/world` is the three.js engine (`index.ts` = `createWorld`, `quality.ts` and `rig-math.ts` are pure, `environment.ts`, `rig.ts`, `picking.ts`, `post.ts`, `scenes/{core,aperture,work,skills,journey,beacon}.ts`, `scenes/artifacts/` (one file per `ArtifactKind` + the registry), `shaders/`, `util/`); `src/controllers/WorldCanvas.tsx` mounts it, `skill-bridge.ts` wires the skill chips to the stars and `case-actions.ts` opens case files (buttons, deep link and 3D picking share it). `src/controllers/world-bridge.ts` parks the live world handle for the intro. `src/audio` is the sound engine: `engine.ts` (state, prefs, `AudioContext` lifecycle; initial bundle), `graph.ts` (ambience, emitters, reverb, UI sounds; lazy chunk), `pure.ts` / `material.ts` / `prefs.ts` (pure, no `AudioContext`: throttle, levels, tuning, generated buffers, listener math, prefs merge).
Nothing structural is left to build. Deviations from the plan are recorded in `ARCHITECTURE.md` §13 (M1–M5).

Aliases (`tsconfig.json`; `vitest.config.mts` mirrors the ones the tests need): `@/*`, `@styles/*`, `@components/*`, `@hooks/*`, `@stores/*`, `@providers/*`, `@utils/*`, `@assets/*`, `@public/*`, `@world` + `@world/*`, `@audio/*`, `@data/*`, `@controllers/*`, `@lib/*`. ESLint forbids importing `three` outside `src/world/**`.

## Architecture in 30 seconds

- **Content is real HTML** (Server Components, indexable). The 3D world is progressive decoration behind it (`pointer-events:none`, `aria-hidden`).
- **Client controllers** (`ScrollProvider`, `RevealController`, `Intro`, `WorldCanvas`, `SoundProvider`, `CaseDialogs`) bind to the DOM through **`data-*`** attributes defined in `src/lib/contract.ts` — never invent an attribute outside that file.
- The **world engine** (`src/world`) is only imported through `import("@world")` inside a client component effect, after `requestIdleCallback`. It exposes `createWorld(opts) → handle` and talks to the UI through **callbacks** (`onPick/onHover/onFrame/onStation`).
- The camera is driven by scroll between **stations** (`[data-station]`); each station has `position/target/offset/mood`.
- Adaptive quality (low/medium/high tiers), sliced boot and the `no-webgl` fallback are part of the design, not a later optimization.

## Project rules

1. **Clean-room.** The reference is a third party's minified build and its linked repository is GPL-3.0. **Do not copy code, shaders, text, names, images or data** from it. Implement from the behavior described in `REFERENCE-ANALYSIS.md`, with your own content and identity.
2. **Secrets.** `.env.local` contains SMTP credentials. **Never** read/print its contents, never commit it (`.env*` is in `.gitignore`). Only the variable *names* matter: `EMAIL_ADDRESS_RECEIVER`, `EMAIL_ADDRESS_SENDER`, `SMTP_HOST`, `SMTP_PORT`, `GMAIL_APP_PASSWORD` (`RESEND_API_KEY` exists but is not used).
3. **i18n.** Every visible string goes into `src/i18n/locales/en.json` **and** `pt.json` with the same keys (including HUD, intro, sound, case files). Rich text: `src/utils/richTextTranslationHandler.tsx`. Non-translatable data lives in `src/data/*`.
4. **Reduced-motion and no-WebGL are first-class paths.** Every new feature needs defined behavior for `prefers-reduced-motion`, for `html.no-webgl` and for a `coarse` pointer. Test all three.
5. **Mandatory cleanup.** In dev, React StrictMode runs effects twice. Every resource (Lenis, ScrollTrigger, renderer, geometries/materials/textures, `AudioContext`, listeners, `requestAnimationFrame`) needs idempotent cleanup. GSAP: `gsap.context()`/`ctx.revert()`. three: `dispose()`. Template in `ARCHITECTURE.md` §11.
6. **Client only.** `three`, GSAP, Lenis and WebAudio never go into Server Components or the initial bundle. `next/dynamic({ssr:false})` does not work in a Server Component — use `import()` in an effect.
7. **Styling.** SCSS Modules per component; colors, timings and radii come from tokens (CSS custom properties) — no magic values. Single layout breakpoint: **900 px**. Use `100svh` and `env(safe-area-inset-*)`.
8. **Accessibility.** Targets ≥ 48 px (40 px on secondary buttons), `:focus-visible` always visible, native `<dialog>` for modals, focus returned on close, `aria-*` on menu/sound state, text with enough contrast over the scene.
9. **Performance.** Respect the budgets in `ARCHITECTURE.md` §9. No heavy work outside the sliced boot; no `three` in the initial bundle (`pnpm run check:bundle` enforces it); images are pre-optimised by `pnpm run optimize:images` and drawn with `items/Picture` (a `<picture>` with AVIF + WebP) — `next/image` is not needed for them.
10. **No analytics/tracking** without an explicit decision from the owner.
11. **Next 16.** The next-intl middleware lives in `src/proxy.ts`. The official documentation for the installed version is at `node_modules/next/dist/docs/01-app` — consult it before using an API you don't know well.
12. **Scope.** Do not refactor what the task does not ask for. Do not add a dependency outside the list in `GAP-ANALYSIS.md` §3 without justifying it in the task.

## Workflow

1. Open `.claude/docs/TASKS.md`, pick the next task whose dependencies are all `[x]`, and read its file and the docs it cites.
2. Branch from `v3`: `feat/T07-hud-nav` (or `fix/…`, `chore/…`, `docs/…`).
3. Implement only the task's scope; check each **acceptance criterion**.
4. Run the verification (below). Validate visually in the browser at **1440 px** and **390 px**, with `prefers-reduced-motion` on and with WebGL disabled (once there is a world).
5. Mark the task in `.claude/docs/TASKS.md` (`[x]`) and update the docs if something changed (mainly `REFERENCE-ANALYSIS`/`ARCHITECTURE` if you deviated from the plan — record why).
6. **Commits:** Conventional Commits (`feat:`, `fix:`, `chore:`, `docs:`, `refactor:`, `test:`). Commit/push/PR **only when the user asks**.

### Definition of Done

- [ ] `pnpm run lint` and `pnpm exec tsc --noEmit` pass with no errors; `pnpm run build` passes
- [ ] Task acceptance criteria met
- [ ] pt and en complete; no hard-coded strings in the component
- [ ] Verified at 1440 px and 390 px; reduced-motion; no-WebGL (if applicable); no console errors
- [ ] Cleanup verified (mount/unmount without leaking listeners/GPU/audio)
- [ ] New pure logic has a unit test in `tests/unit`; a new user flow has an e2e spec in `tests/e2e`
- [ ] Docs updated if there was a deviation from the plan

### Code conventions

- All code, comments, identifiers, commit messages, PR text and project documentation are written in **English**, even when the conversation with the user happens in Portuguese. Only the site copy is bilingual (en/pt, via next-intl).
- Project documentation lives under `.claude/docs/` (not a top-level `docs/` folder). `CLAUDE.md` and `README.md` stay at the repo root.
- Strict TypeScript; no `any` without justification. Section components are **server** components by default; only add `"use client"` when you need state/effects/DOM.
- Content not yet written: use the `TODO(content)` marker (e.g. `// TODO(content): QRypt case file`) and list it in the task.
- One component per file, styles in `src/styles/<Name>.module.scss` (the repo's current convention).

## Known pitfalls

- **Verifying the 3D here:** on the owner's Mac headless Chrome also runs on the real GPU with `--use-angle=metal --disable-gpu-sandbox` (boot ≈ 0.3 s, real frame rates, realistic intro timings) — use that for timings and swiftshader for the software-GL path. Software GL needs `--use-angle=swiftshader --enable-unsafe-swiftshader`; software GL renders at ~1–3 fps, so frame-rate claims (60 fps) cannot be checked in it and shader-heavy boot stages (PMREM bake ≈ 2–3 s) look far worse than on a GPU. It also emits a `GPU stall due to ReadPixels` console warning that a clear-only WebGL page reproduces — it is not an app bug. Wait on *rendered frames* / polled state, never fixed sleeps. `world:*` `performance.measure` entries list the boot stages.
- **Never toggle the visibility of something that owns a light** (aperture's three lights, the journey's comet): the light count is part of every lit material's shader program, so it recompiles them all. That is why far scenes *scale* to nothing (`Region.fade`) and are only *hidden* — after the compile stage, so nothing compiles lazily — when they own no light. Fogged far objects otherwise show up as dark silhouettes stacked in front of the scene you are looking at. The work corridor is the one multi-object scene: it shows **all five artifacts at once** from any of its stations (one fade factor, from the camera's distance to the nearest artifact, in `scenes/work.ts`) and its materials opt out of the fog (`unfog`) — never go back to per-artifact fading, and keep new multi-object scenes behaving the same way (`tests/unit/work-region.test.ts`).
- Shader programs depend on the render target: the composer's variants are compiled when it loads (`post.ts`). A tier step-down also recompiles the fbm users (the `OCTAVES` define) — a few programs, once.
- In headless Chrome with reduced motion, wait for the canvas to be fully opaque before comparing screenshots: after a station cut it fades back in over 1.4 s, and a shot taken mid-fade shows the CSS fallback background.
- The camera smoothing caps `dt` at 0.05 s, so at very low fps the camera and the iris take many real seconds to settle: by design.
- `html.is-intro` is added before hydration **only on a fresh visit** (navigation type `navigate`/`prerender`, no hash, at the top, motion allowed) and is removed by `controllers/Intro.tsx` on every path (finish, skip, error, watchdog, unmount). The script forces `scrollRestoration = "manual"` for the intro and `Intro` puts it back to `auto` — leave that pair alone, or a reload mid-page replays the intro and jumps to the top. The intro's `data-hero-ch` / `data-hero-item` elements have no CSS hidden state: only `gsap.set` hides them, behind the opaque overlay.
- **Sound:** nothing audible and no `AudioContext` exists until a visitor turns sound on; a saved "on" waits for the first pointer/key gesture (or starts at once if the document already had user activation, e.g. after a language switch). Keep the `AudioContext` creation synchronous inside that gesture (Safari) and keep `graph.ts` the only importer of node-building code, or the engine leaks into the initial bundle (rule 6).
- `TODO(content)` strings are **hidden in production and shown in `next dev`** (`src/utils/content.ts`). If something is "missing" on the live site, check `pnpm run check:i18n` first A project's `stack` may hold a `TODO(content)` chip too: `WorkApp` and `CaseApp` filter stacks through `visible()`, so the chip (and a Stack block left empty) disappears in production, and `check:i18n` lists it as `data: <id>.stack`. A featured project may have empty `links` (its case file is its content); an archive one may not.
- Switching language: next-intl navigates to a prefixed URL and the proxy redirects `/en` → `/`, which drops the `#hash`; `LanguageSwitch` restores it (and, for keyboard users, the focus) from a `sessionStorage` stash. Its size is fixed on purpose and it navigates only after the thumb lands, because the locale change remounts the page and the control with it — keep both, or the neighbours jump or the slide is cut in half. Don't "simplify" that away.
- **Grouped projects (Magipass + Saideira):** a featured project can carry `variants` (a second app that shares its article, case file and 3D object behind a switch), so two near-identical products cost one of the five slots. The chosen app lives only in `useUiStore.variants` (the article switch, the case-file switch and the 3D object all read it): never keep a second copy in component state. A variant's text and image are keyed by **its own id** (`Work.projects.<id>`, `Case.<id>`, `assets-src/projects/<id>.png`), and an app id (not only a project id) is a valid `#case-<id>`. Every app's panel stays in the HTML (`hidden` on the others): do not render only the selected one. In `phone-pass` the frame, the card focus and the sky mood all derive from one spring (`selection`); the artifact is driven only through `setVariant` (never rebuilt). Details in `ARCHITECTURE.md` §13.
- **Contact API (T32):** every visitor string is data. `lib/email.ts` escapes the HTML part and strips line breaks from headers; the route answers only generic statuses (the form picks the translated message by status code) and never returns nodemailer's `info`. The honeypot field `website` must stay in the DOM (bots fill it) but out of reach of people. The rate limit is per server instance — see `.env.example`.
- **Bundle (T34):** `import * as z from "zod/mini"` (and even named imports of `zod/mini`) defeat tree-shaking in Turbopack and bundle ~50 locale files (~230 KB raw). The form therefore loads `validations/emailForm.ts` with `import()` on first focus; do not import it statically from client code. `pnpm run check:bundle` guards the initial JS and keeps `three` out of it. Measure with a production build only.
- **Images (T31):** never edit `public/img/**` or `src/data/project-images.ts` by hand — drop the original in `assets-src/`, run `pnpm run optimize:images`. Components draw them with `items/Picture` (AVIF + WebP `<picture>`, intrinsic `width`/`height`); `next/image`'s optimiser is deliberately not used (they are already optimised). `sharp` is a runtime dependency: the OG route runs it at build time.
- **SEO (T30):** every absolute URL comes from `lib/site.ts` (`NEXT_PUBLIC_SITE_URL` → Vercel URL → localhost). The OG card lives under `/og/<locale>`, which `src/proxy.ts` must not prefix. Lighthouse's canonical audit fails when the built `NEXT_PUBLIC_SITE_URL` differs from the host you audit: build with the same origin you test.
- **Text over the scene (T33):** axe cannot judge contrast over the live canvas; `node scripts/contrast-audit.mjs` does. Any new text that sits over the world must be run through it. The right-hand nav rail has no pane (T07 update): its labels rely on a dark `text-shadow` halo and a brighter idle colour, and only show on hover, so audit it with `--hover-rail`.
- **Probes can leak, too (T34):** holding a WebGL context in a `Map`, returning an element from Playwright's `waitForFunction`, or leaving a CDP `Runtime.queryObjects` group open keeps canvases alive and looks like an app leak. Release them (see `scripts/perf-audit.mjs`).
- **pnpm:** this repo uses pnpm 11 only: there is no `package-lock.json`, and an `npm install` would create a second lockfile that CI ignores. (1) **Settings live in `pnpm-workspace.yaml`**, not in `package.json` or `.npmrc` (that is where `overrides` went; `package.json` `overrides` is npm's field and pnpm does not read it). (2) **Dependency install scripts are denied by default and `strictDepBuilds` fails the install on an unreviewed one:** when a new dependency (or a bump) trips `ERR_PNPM_IGNORED_BUILDS`, decide in `allowBuilds` (`true`/`false`) instead of using `dangerouslyAllowAllBuilds`. The five current ones are `false` on purpose: native binaries ship prebuilt through optional packages and `sharp@0.35` has no install script. (3) **Forwarding arguments:** pnpm passes `--` through literally, so write `pnpm run start -p 3100`, never `pnpm run start -- -p 3100` (Next reads `-p` as the project directory and the server never starts). (4) `node_modules` is strict, so importing a package that is not in `package.json` usually fails to resolve even when another dependency pulled it in. Add it as a dependency. (5) Binaries: `pnpm exec <bin>` replaces `npx`.
- **Tools that rewrite files:** a Turbopack build with a different `distDir` edits `tsconfig.json` (`include`); `git checkout tsconfig.json` afterwards. `pkill -f "<pattern>"` matches the shell that runs it — kill servers by PID.
