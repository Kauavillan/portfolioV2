# Portfolio — Kauã Villa Nova

Bilingual (pt/en) personal portfolio built with **Next.js 16**: an explorable 3D world. Scrolling flies the camera through a three.js scene, with a HUD, a cinematic intro, procedural spatial sound and a "case file" for each project. The content is real, indexable HTML underneath; the 3D is progressive decoration on top, so the site is complete without WebGL, without JavaScript motion (`prefers-reduced-motion`) and without the engine at all (kill switch).

Inspired by the *experience* of [2k-aakaash.vercel.app](https://2k-aakaash.vercel.app) (a scroll-driven, explorable 3D portfolio). Nothing of its code, shaders, text, images or brand is used: the world, copy, palette and sound are original.

## Running

Needs **Node ≥ 22** (the content checks load TypeScript with Node's built-in type stripping) and **[pnpm](https://pnpm.io/installation)**. The pnpm version is pinned by `packageManager` in `package.json`, and pnpm's own settings (overrides, the dependency build-script allowlist) live in `pnpm-workspace.yaml`.

```bash
pnpm install --frozen-lockfile   # respects pnpm-lock.yaml
pnpm run dev                     # http://localhost:3000  (Portuguese at /pt)
pnpm run build && pnpm start
```

| Command | What it does |
|---|---|
| `pnpm run lint` · `pnpm run typecheck` | ESLint (also forbids `three` outside `src/world`) · `tsc --noEmit` |
| `pnpm test` | Vitest: unit tests of the pure logic, the contact API with a mocked transport, i18n parity, image budgets (~0.3 s) |
| `pnpm run test:e2e` | Playwright against a **production** build (`pnpm run build` first). See below |
| `pnpm run check:i18n` | en/pt parity + data coverage, and lists the pending `TODO(content)` items |
| `pnpm run check:bundle` | after a build: initial JS ≤ 230 KB gzip, `three` and the audio graph only in lazy chunks |
| `pnpm run optimize:images` | rebuilds `public/img/**` (AVIF + WebP, textures) and `src/data/project-images.ts` from `assets-src/` |
| `pnpm run generate:icons` | rebuilds the PNG icons from the SVG mark |
| `node scripts/perf-audit.mjs` · `--leaks` · `--hidden` | load metrics, FPS along the scroll path, 10-rebuild leak check, hidden-tab check |
| `node scripts/contrast-audit.mjs` | WCAG contrast of the text over the live 3D scene, per station |

### End-to-end tests

```bash
pnpm run build
pnpm exec playwright install chromium   # once (CI does this)
pnpm run test:e2e                       # starts `next start` on :3100
PW_CHANNEL=chrome pnpm run test:e2e     # use the installed Chrome instead
PW_GL=metal pnpm run test:e2e           # real GPU on a Mac (default: software WebGL)
PW_BASE_URL=https://preview.example pnpm run test:e2e   # against a deployed preview
```

They cover: both languages load with no console errors, the intro (skip by button and key), navigation and focus, case files (button, Esc, deep link, focus returned), `prefers-reduced-motion`, a world-less (`no-webgl`) page, SEO endpoints, the contact form (API mocked), axe on the home, an open case file, the sound panel and the phone menu, keyboard-only paths, and a leak check. The WebGL specs are the fragile ones on software GL; the `no-webgl` specs do not depend on a GPU.

CI (`.github/workflows/ci.yml`): lint → typecheck → unit tests → build → bundle budget, plus a separate e2e job.

## Configuration

Copy `.env.example` to `.env.local` and fill it in (never commit it). Names only are documented there:

| Variable | Purpose |
|---|---|
| `EMAIL_ADDRESS_RECEIVER`, `EMAIL_ADDRESS_SENDER`, `SMTP_HOST`, `SMTP_PORT`, `GMAIL_APP_PASSWORD` | the contact form (`/api/email`, nodemailer over SMTP) |
| `NEXT_PUBLIC_SITE_URL` | the canonical origin: canonical/hreflang/Open Graph/sitemap/JSON-LD |
| `NEXT_PUBLIC_DISABLE_WORLD=1` | **kill switch**: build without the 3D engine (the site behaves as if WebGL were missing). Remove it and redeploy to bring the world back |

## Deploying

[`.claude/docs/DEPLOY.md`](.claude/docs/DEPLOY.md) is the runbook: environment, the real-device preview checklist, the production smoke test, tagging, and the **rollback ladder** (kill switch → promote the previous deployment → go back to the `v2-final` tag).

## Documentation

| | |
|---|---|
| [`CLAUDE.md`](CLAUDE.md) | Guide for Claude Code and collaborators: rules, workflow, conventions, pitfalls |
| [`.claude/docs/ARCHITECTURE.md`](.claude/docs/ARCHITECTURE.md) | Architecture, contracts, budgets (measured) and every deviation from the plan |
| [`.claude/docs/PERFORMANCE.md`](.claude/docs/PERFORMANCE.md) | Measured bundle, load, FPS, leaks, Lighthouse and contrast numbers |
| [`.claude/docs/DEPLOY.md`](.claude/docs/DEPLOY.md) | Deploy, rollout and rollback |
| [`.claude/docs/CONTENT.md`](.claude/docs/CONTENT.md) | Content and decisions that depend on the owner |
| [`.claude/docs/TASKS.md`](.claude/docs/TASKS.md) | The 37-task backlog (M1–M5) with acceptance criteria and results |
| [`.claude/docs/REFERENCE-ANALYSIS.md`](.claude/docs/REFERENCE-ANALYSIS.md) | The feature spec this was built against, and what was replicated, adapted or left out |
| [`.claude/docs/GAP-ANALYSIS.md`](.claude/docs/GAP-ANALYSIS.md) | Where the project started and what was resolved |

## Stack

Next.js 16 (App Router, Turbopack) · React 19 · TypeScript · next-intl · SCSS Modules + CSS custom properties · three.js (imperative, lazy) · GSAP + ScrollTrigger · Lenis · WebAudio (procedural, no files) · zustand · react-hook-form + zod · nodemailer · sharp · Vitest · Playwright + axe.
