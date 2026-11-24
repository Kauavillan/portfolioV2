# Deploy and rollout (T37)

What is **ready** (done and checked from this repository) and what only **you** can do (accounts, secrets, real devices, a domain). Nothing here has been pushed, merged, tagged or deployed.

## 1. Already verified locally

| Check | Result |
|---|---|
| `npm run lint` · `typecheck` · `test` (109) · `check:i18n` · `build` · `check:bundle` | green |
| Playwright e2e against `next start` (desktop + phone profiles, `no-webgl`, reduced motion, axe, keyboard, leaks) | green |
| **Kill switch** — `NEXT_PUBLIC_DISABLE_WORLD=1 npm run build` | no three.js chunk is emitted (`node scripts/check-bundle.mjs --expect-no-world` ✔); the site renders as `no-webgl`; Lighthouse 86–100 / 100 / 100 / 100 |
| SEO endpoints — `/manifest.webmanifest`, `/robots.txt`, `/sitemap.xml`, `/og/en`, `/og/pt`, `/icon.svg`, `/apple-icon.png` | 200, correct content types; per-language `title`/`description`/canonical/hreflang/`og:*`/JSON-LD |
| Contact API — escaping, header injection, limits, honeypot, rate limit, generic errors | unit-tested with a mocked transport (`tests/unit/email-route.test.ts`) |
| Secrets | none in the tree or in `git log` of this branch; `.env.example` holds names only |

## 2. You need to do

### 2.1 Configure the host (Vercel)

Project → Settings → Environment Variables (Production **and** Preview). **Do not paste values into issues, PRs, chat or logs.**

| Name | Notes |
|---|---|
| `EMAIL_ADDRESS_RECEIVER` | where the form's messages arrive |
| `EMAIL_ADDRESS_SENDER` | the SMTP login |
| `SMTP_HOST` | e.g. `smtp.gmail.com` |
| `SMTP_PORT` | `465` (implicit TLS) or `587` (STARTTLS) |
| `GMAIL_APP_PASSWORD` | with Gmail: a 16-character *app password* |
| `NEXT_PUBLIC_SITE_URL` | the final origin, no trailing slash, e.g. `https://yourdomain.dev`. Without it the Vercel production URL is used — fine for `*.vercel.app`, wrong for a custom domain. Canonical, hreflang, OG, sitemap and JSON-LD all derive from it |
| `NEXT_PUBLIC_DISABLE_WORLD` | leave **unset**; `1` is the emergency switch (§4) |

`RESEND_API_KEY` is unused by the code: remove it from your local `.env.local` (this repo never reads that file). It is not in `.env.example`.

### 2.2 Preview first

1. Open a PR from this branch → Vercel builds a preview. Check the build log: no errors, and `/og/en` / `/og/pt` in the route list.
2. **Real devices** — iPhone/Safari and an Android/Chrome phone, ideally a mid-range one:
   - [ ] intro plays once, skip works, nothing flashes; reload mid-page: no intro and no jump to the top
   - [ ] scrolling is smooth through all six sections and the five project stations; note the lowest frame rate and where (the quality tier steps down by itself — that is expected on weak phones)
   - [ ] sound: off by default; tap the control → fades in; works after the screen was locked and unlocked; Safari needs the tap (it is the gesture)
   - [ ] `100svh` / safe areas: nothing under the notch or the home bar; the sound control and the HUD do not collide with the browser bars
   - [ ] a case file opens from the button **and** by tapping its 3D object; Esc/close returns focus; the page behind does not scroll
   - [ ] the contact form: invalid input → translated errors; a real message arrives in your inbox as plain, inert text
   - [ ] switch language mid-page: stays on the same section
3. **Screen reader** (not done here — it cannot be): VoiceOver in Safari on macOS, and once on iOS. Home, open a case file, the sound panel, the form.
4. Re-run on the preview URL: `PW_BASE_URL=<preview> npx playwright test`, `node scripts/perf-audit.mjs --url <preview>`, and Lighthouse on `/` and `/pt` (mobile).
5. **Test the kill switch on the preview:** set `NEXT_PUBLIC_DISABLE_WORLD=1` on the *preview* environment, redeploy, confirm the site works as plain 2D, then remove it.
6. Share-card previews (Facebook Sharing Debugger, X/Twitter card validator, LinkedIn Post Inspector, WhatsApp): both `/` and `/pt` must show title, description and the 1200×630 image. ⚑ **Approve the OG card and the icon** (`/og/en`, `/icon.svg`) — they are my own design.
7. Rich Results Test on `/` and `/pt`: the `Person` and `ItemList` blocks parse.

### 2.3 Go live

- [ ] **Domain:** the current domain points at the Vercel project. The previous site had only `/` and `/pt` (the same URLs), so no redirects are needed; add them to `next.config.ts` → `redirects` if you know of others.
- [ ] **Merge:** `v3` → `main` through a PR (squash or merge, your call). Before merging, tag the **current** `main` so there is something to go back to: `git tag v2-final main && git push origin v2-final`.
- [ ] After merging: `git tag v3.0.0 && git push origin v3.0.0`.
- [ ] **Production smoke test:** send a real message through the form and read it; open `/`, `/pt`, `/sitemap.xml`, `/robots.txt`, `/manifest.webmanifest`; run Lighthouse on production; check the share cards once more.
- [ ] **Analytics:** none (decision D7). Nothing to configure.
- [ ] Submit `https://<domain>/sitemap.xml` to Google Search Console if you use it.

## 3. After launch (first 48 h)

- Vercel → Logs: look for 500s on `/api/email` (a misconfigured variable logs its *name*, never its value).
- Ask people on weak phones how it feels; the quality tier is invisible to them but not to you: if many report stutter, lower `QUALITY_CONFIG.minCores` / start at `low` for coarse pointers (`src/world/quality.ts`) — a one-line change with unit tests.
- The form's rate limit is per server instance; if you see spam, move `lib/rate-limit.ts`'s store to Upstash/Redis.
- Open adjustment tasks for anything found.

## 4. Rollback

In order of speed:

1. **The 3D misbehaves in production** (frame rate, a driver bug, a crash on some phones): set `NEXT_PUBLIC_DISABLE_WORLD=1` in Vercel and **redeploy**. The engine is not even built; the site runs as the 2D version with the CSS background. No code change, no revert. Remove the variable and redeploy to bring the world back.
2. **Something else is broken:** Vercel → Deployments → the previous production deployment → *Promote to Production* (instant, no rebuild).
3. **Go back to the old site entirely:** the `v2-final` tag (§2.3) is the last commit before this release: redeploy it, or `git revert -m 1 <merge commit>`.

The migration is also reversible at the content level: every v3 feature is behind a flag or a component that can be removed on its own (sound: `SoundProvider`; intro: `Intro`; world: the kill switch).
