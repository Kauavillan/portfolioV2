# Content and identity

The **code** side is planned in `.claude/docs/TASKS.md`. The **content** side depends on you (Kauã) and blocks specific tasks. This document lists what needs to be decided and written, with the expected formats.

> Clean-room rule: the reference's content, sector names, tone and images belong to its author. Write your own. The reference serves as a **structure model**, not as text.

## 1. Pending decisions (with suggested default)

| # | Decision | Suggested default | Blocks |
|---|---|---|---|
| D1 | **World theme/metaphor.** The reference uses a "space observatory" (star, rings, lens, constellation, beacon). Keep space or create another world (e.g. neon city, ocean, circuit)? | Keep the **mechanics** identical and use your own space theme with **your own names and palette** (so tasks T17–T24 hold as written). If you pick another theme, only T17–T24 change (scenes), the rest does not | T03, T17–T24 |
| D2 | **Which 5 projects go into the 3D world** (one 3D artifact each) | InIn · Magipass (with Saideira) · QRypt · Entropyle · DeepQuiz. They go in the *archive*: WeGIA, NeonNest, Space Tourism (WeGIA moved there when InIn took the first slot, 2026-12-01) | T11, T14, T21 |
| D3 | **Palette and fonts** | Start from the reference's tokens (`--ink`, `--star`, `--solar`, `--ion`) and swap the main accent for your own | T03 |
| D4 | **Names of the 6 sectors** (shown in the locator) | Pick your own names, 1–2 words, pt/en | T04 |
| D5 | **Booking link** ("Book a call") | If you don't have one, replace the CTA with "Get in touch" → `#contact` | T07, T13 |
| D6 | **Project images and video** for case files and 3D textures | Current screenshots in `public/img/projects/`; redo them as clean 1600×1000 shots when possible | T14, T21, T31 |
| D7 | **Analytics** | None (same as the reference) | — |
| D8 | **Photo/avatar** | The reference shows no photo. Today `profile-avatar.png` (1.4 MB) is used in `About.tsx`. Decide: remove it, or keep a small (optimized) photo in About | T10, T31 |

## 2. What to write (checklist per block)

All site copy is written in both `pt` **and** `en` (the site stays bilingual). Keep sentences short; the text shares the screen with a 3D scene behind it.

### Home (F30)
- [ ] Label (one line): e.g. "Full Stack Developer"
- [ ] Name displayed as split letters (`Kauã` or `Kauã Villa Nova`) — watch out for accents in the separated letters (`aria-label` on the `h1` with the full name)
- [ ] Lead (1 sentence, ≤ 90 characters)
- [ ] 2 CTAs (primary / secondary) and status ("Open to new projects")
- [ ] Socials: GitHub, LinkedIn (already in `src/utils/commonUrls.tsx`)

### About (F30)
- [ ] Title (1 sentence)
- [ ] 3 short paragraphs (education, mobile/front-end focus, working principle) — reuse the current `About.aboutText`
- [ ] 2 "services" (title + 1–2 sentences): e.g. *Mobile (Expo/React Native)* and *Web (Next.js)*

### Work (F30, F31, F32) — per featured project (5)
- [ ] `kind` (e.g. "Mobile app · Expo")
- [ ] `lead` (1–2 sentences)
- [ ] Technology chips (6, **not translated**)
- [ ] Links: website, code, store(s)
- [ ] **Case file**: *problem* (2 sentences), *my role* (1 sentence), *key features* (3–4 items), *technical challenges* (2–3 items), *results* (1–3 items), *stack* (chips), extra links
- [ ] Image (optional) + descriptive `alt` in pt/en
- [ ] Mapping to a 3D artifact (see §4)
- [ ] `mood`: 2 colors (hex) that tint the sky when the project is in focus

### Archive (F32)
- [ ] Smaller projects: name, 1 line, link (NeonNest, Space Tourism, others)

### Skills (F30)
- [ ] 5–7 groups (e.g. Languages, Front-end, Mobile, Backend & data, Payments, Tools, Design)
- [ ] Each skill with `evidence`: **`shipped`** (used in a published project above → bright star) or **`stated`** (known, but without a project → dim star). Be honest: the section legend explains the difference

### Journey (F30)
- [x] 6–9 milestones (date + title + 1 sentence). Done 2026-12-01 with 6 career/study milestones from the résumé (see §7). `milestoneCount` = number of milestones

### Contact (F30)
- [ ] Title + lead; CTAs; contact list (email, GitHub, LinkedIn); keep the current **form**
- [ ] Decide whether the phone number appears (the reference shows it; it is optional)

### HUD, intro and sound
- [ ] HUD texts (Menu/Close, "Book a call", "Skip intro", "Scroll to explore"), intro ("Loading the 3D world…") and sound panel — pt/en

### Metadata (F36)
- [ ] `title` and `description` per language, 1200×630 OG image, JSON-LD `knowsAbout`

## 3. Data model (TypeScript — target of T04)

```ts
// src/data/types.ts
export type ArtifactKind = "phone-pass" | "qr-lattice" | "tile-grid" | "neural-graph" | "terminal" /* …open-ended; 1 per project */;
export type Evidence = "shipped" | "stated";
export type SectorKey = "home" | "about" | "work" | "skills" | "journey" | "contact";

export interface Project {
  id: string;                         // stable slug: "magipass"
  artifact: ArtifactKind;             // which 3D object (T21)
  mood: [string, string];             // 2 hex colors
  image?: { src: string; width: number; height: number };   // case file (T14/T31)
  texture?: string;                   // optional 3D texture (T21)
  stack: string[];                    // chips (not translated)
  links: { website?: string; github?: string; appStore?: string; playStore?: string };
  featured: boolean;                  // true = 3D world + article; false = archive
  type: "professional" | "personal";
}
export interface SkillGroup { id: string; skills: { name: string; evidence: Evidence }[] }
export interface Milestone  { id: string; date: string /* "2025-07" */ }   // texts live in i18n
```

Translatable texts live in `src/i18n/locales/*.json`, keyed by `id` (see `ARCHITECTURE.md` §8).

## 4. Suggested project → 3D artifact mapping

Each artifact is a simple procedural object (primitives + 1 material/shader), lightly animated. Suggestions (all open — they are ideas, not obligations):

| Project | Type | 3D object idea |
|---|---|---|
| Magipass | mobile app · passes/offers | floating pass card with a chip and a rotating holographic stripe |
| QRypt | QR Code security | matrix of instanced cubes forming a QR, with a lock/ring that "signs" it |
| Entropyle | word game | grid of letter tiles (instanced) that change color and shuffle (entropy modifier) |
| DeepQuiz | AI-powered quiz | graph of connected glowing nodes with a central "?" |
| InIn | regional innovation ecosystem platform | a network of nodes (organizations, people, projects, events, opportunities) around a map-pin hub, over topographic contour lines |
| WeGIA (archive) | NGO web system | (no artifact — goes to the archive; its former module globe was removed with it) |
| NeonNest (archive) | cyberpunk e-commerce | (no artifact — goes to the archive) |

## 5. Inventory of current assets and destination

| Asset | Status | Destination |
|---|---|---|
| `public/img/projects/*.png` (10 files, up to 2.8 MB) | ✅ **Done (T31/T36):** the five in use are in `assets-src/projects/` (not served) and become AVIF + WebP variants in `public/img/projects/`; the five unreferenced ones (`address-tracker`, `card-form`, `multi-step-form`, `neonnest`, `space-tourism`) were deleted | `pnpm run optimize:images` after changing anything in `assets-src/` |
| `public/img/profile-avatar.png` (1.4 MB) | ✅ kept (D8), now `assets-src/profile-avatar.png` → 176/264 px variants (3–8 KB) | — |
| `public/icons/*.svg` (19) and `IconsProvider` | ✅ the SVGs were deleted (the technology chips are text); `IconsProvider` keeps the 8 UI icons | — |
| `public/{file,globe,next,vercel,window}.svg` | ✅ removed | — |
| Favicon/PWA icons | ✅ `src/app/icon.svg`, `apple-icon.png`, `public/pwa/icon-*.png` (one mark, `pnpm run generate:icons`) | ⚑ approve the design |
| OG image | ✅ generated per language at `/og/en`, `/og/pt` (62 KB) | ⚑ approve the design |

## 6. Translation rules

- Identical keys in `en.json` and `pt.json` (test in T35).
- Rich text: reuse `src/utils/richTextTranslationHandler.tsx` (`<highlight>`, `<break>`, `<rainbow>`); avoid HTML outside this set.
- Short UI text (HUD, buttons): the pt version must not break the layout — test at 390 px.
- Technical terms (Next.js, WebGL…) are not translated.

## 7. M1 status: decisions taken and content still missing (2026-11-23)

M1 (T01–T14) shipped with **defaults for the pending decisions** so nothing blocked. Each is easy to change; please review them.

| # | What was done | Where to change it |
|---|---|---|
| D1 | Own space-station theme (names below); only affects T17–T24 later | `Sectors.*` in `en.json`/`pt.json`, `src/data/world.ts` |
| D2 | Featured: InIn · Magipass (+ Saideira) · QRypt · Entropyle · DeepQuiz. Archive: WeGIA, NeonNest, Space Tourism | `featured` in `src/data/projects.ts` |
| D3 | Own accent: coral `#ff7a59` + periwinkle `#7da2ff` (contrast checked) | `src/styles/_tokens.scss` only |
| D4 | Sectors: Launch pad · Crew deck · Cargo bay · Star chart · Flight log · Signal tower (pt: Lançamento · Tripulação · Hangar · Carta estelar · Diário de bordo · Torre de sinal) | `Sectors.*` |
| D5 | No booking link → "Get in touch" → `#contact`; contact CTA is `mailto:` | `Hud.cta`, `Contact.*` |
| D6 | Current screenshots/logos reused in the case files (`object-fit: contain`); no new shots | `image` in `projects.ts` (T31 optimizes) |
| D7 | No analytics | — |
| D8 | Avatar kept, small (88px) in About | `src/components/sections/About.tsx` |

### Placeholders (`TODO(content)`) — hidden on the production site, visible in `next dev`
Run `pnpm run check:i18n` for the live list. As of 2026-12-02 no `TODO(content)` string is left in `en.json`/`pt.json` (DeepQuiz's role and challenge were the last ones: role = conceived and built it alone, mainly for personal use; challenge = a uniform way of sending data to the API so the response always comes back as expected). What remains are markers in `src/data/projects.ts`:
- InIn (added 2026-12-01): its public link (`links` is empty until it has one) and whether it is a *professional* or a *personal* project (assumed professional)
- Saideira: the rest of its stack (copied from Magipass) and the App Store link once the iOS app is published

### New copy added in M2
- `Footer.world` — "World rendered live with three.js." / "Mundo renderizado ao vivo com three.js." (shown only while the 3D world is actually rendered). Please read it in both languages.

### Decisions taken in M3 (no new copy: the 3D world has no text)
- The five 3D objects follow the suggested mapping — Magipass: holographic pass card · QRypt: QR lattice with a padlock · Entropyle: flipping tile board · DeepQuiz: neural graph around a "?" · InIn: ecosystem map — each tinted by its project's `mood`. Swap a project's object by changing `artifact` in `src/data/projects.ts` (the five kinds live in `src/world/scenes/artifacts/`).
- InIn's copy: the short description is `Work.projects.inin.lead`; the long one is split in the case file, its first paragraph as `Case.inin.problem` and the second one as the `Case.inin.features` list (nothing added, nothing dropped). Its image is `assets-src/projects/inin.png`. WeGIA keeps only its archive line (`Work.projects.wegia`); its old case-file text is in git history.
- Only Magipass's object shows its image (512 px). The other screenshots are 1863–2926 px wide, and the engine refuses textures above 1024 px: once T31 ships optimized variants, set `wantsTexture` on that project's artifact kind to use them.
- Hovering a project object only changes the cursor and scales the object; clicking or tapping it opens the case file. Keyboard users keep the "Open case file" buttons.

### Decisions taken in M4 (intro and sound)
- **The sound is mine, please listen to it.** Everything is generated live (no files) in a G-major pentatonic: a low drone (G1/D2/G2), one hum per sector (an interval that climbs from home to contact), a chime per station that climbs the scale as you scroll down, and soft ticks for hover / opening / closing a case. It is **off by default**; turn it on with the control at the bottom-right and try it with headphones, between sectors. Pitches and levels are constants at the top of `src/audio/material.ts` and `src/audio/graph.ts` — easy to retune.
- The intro line is `Kauã Villa Nova · Portfolio` / `Portfólio` (`Intro.line`); skip button, loading status and every sound-panel label are in both languages (`Intro.*`, `Sound.*`) — please read them.

### Also needed (not placeholders — simply absent)
- **Journey:** rebuilt on 2026-12-01 from the owner's résumé: 6 milestones (IT technician course 2020, first internship 2022-04, Information Systems degree 2023-03, Lar Abrigo 2023-04, DTO Publicidade 2024-03, Prion Software 2024-06), each dated by when it started. The five old entries that tracked this portfolio's git history (portfolio v1/v2, DeepQuiz, Entropyle, v3) were dropped, since the projects already live in Work. A date may be `YYYY` when the month is unknown (the course start). Not dated, so not listed: Magipass, Saideira, QRypt, the first Frontend Mentor projects. `MILESTONES.length` also sizes the 3D helix.
- **Skills:** ~~confirm Stripe / RevenueCat~~ done 2026-12-01: both are `shipped` (Magipass and Saideira use them) and are chips in both stacks, which raised the chip cap from 6 to 7.
- Reused from you: the two About paragraphs (verbatim) and the facts in your project descriptions. **Written by me as first drafts — please read them in both languages, it is your voice:** the hero lead, About title and services, section titles/leads, the one-line project leads and `kind`s, the case-file *problem / features / outcomes* lines (derived from your old descriptions, no invented facts), the journey milestone texts, and the HUD / intro / sound / contact strings.

### Decisions taken in M5 (release) — please review
- **OG card and icon are mine.** The card (`/og/en`, `/og/pt`): dark ink, a coral "sun" with two orbits, your name, your job title and "Next.js · Expo · TypeScript · three.js". The icon: an orbit ring with a coral dot and a star on `--ink`. Change the card in `src/app/og/[locale]/route.tsx` (text comes from `Meta.siteName` / `Meta.jobTitle`) and the icon in `src/app/icon.svg` + `scripts/generate-icons.mjs`.
- **Structured data exposes no e-mail and no phone** — only name, role, links (GitHub/LinkedIn) and the skills from `skills.ts` (`knowsAbout`). Add `email` to `components/shell/JsonLd.tsx` if you want it public.
- **The site URL** comes from `NEXT_PUBLIC_SITE_URL` (see `.env.example`). It decides every canonical, hreflang, OG and sitemap URL: set it to your real domain.
- **Contact form:** 3 messages per IP per 10 minutes, subject ≤ 120 and message ≤ 4000 characters (`EMAIL_LIMITS` in `src/validations/emailForm.ts`); a hidden "website" field catches bots. The visitor sees three translated messages: check the fields / too many messages / something went wrong (`EmailForm.messages.*`, `Validations.*` — new: `rateLimited`, `subjectTooLong`, `messageTooLong`).
- **Accessible name of the language buttons** is now "EN, English" / "PT, Português".
- **Alt texts** of the five case-file images already exist in both languages (`Case.<id>.imageAlt`); the screenshots are still the old ones (D6). If you redo them (clean 1600×1000), drop them in `assets-src/projects/` under the same names and run `pnpm run optimize:images`.
- **Still open from earlier milestones:** the 24 `TODO(content)` entries (`pnpm run check:i18n` lists them). None blocks the release: placeholders are hidden in production.


### Saideira, grouped with Magipass (added after M5): please review
- **Decision:** Saideira shares Magipass's featured slot behind a switch instead of taking a sixth/second one (D2 still reads five projects). Everything about it is in `src/data/projects.ts` (`variants`), the `saideira` keys of `Work.projects` / `Case` in both languages, and `assets-src/projects/saideira.png`.
- **Facts used verbatim from you:** derived from Magipass's structure; exclusive offers at bars and restaurants that serve draft beer; monthly subscription with free drinks at partner venues or other discounts; passes purchase and management, now with free months when a user invites another and management of discounts on the passes; browsing venues with current events and offers; sign-in and user management **repeat Magipass's two bullets word for word**; your role (designed the differences from Magipass, built the new app and API); the challenge (subscription and referral-discount architecture consistent on every platform).
- **Written by me, please read in both languages:** the one-line lead and `kind`, and the "problem" sentence (it frames your description as the need it answers).
- **Assumptions to confirm** (all in `projects.ts` as `TODO(content)` comments except the type): `type` is inherited from Magipass (**professional**); the stack chips are **copied from Magipass** (Expo, Next.js, TypeScript, C#, MariaDB, Stripe, RevenueCat; Stripe and RevenueCat are confirmed for both apps, the rest is not), confirm what the new API really uses; the links are the website and the Google Play page you gave me; there is **no App Store link yet** (`TODO(content)` in `projects.ts`).
- **Outcome:** `Case.saideira.outcomes` says the system was delivered with more than 10 partner venues (your words; "delivered" is mine, change it to "launched" or "in operation" if that is closer).
- **Sky and 3D colors:** amber `#ffb400` and a lighter navy `#2f6f9f` derived from the logo (`mood` of the variant). Change it in `projects.ts`.
