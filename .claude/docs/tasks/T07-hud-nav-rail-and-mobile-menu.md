# T07 — HUD: top bar, nav rail and mobile menu

| Phase | Size | Depends on | Covers |
|---|---|---|---|
| 1 · M1 | M | T04, T05, T06 | F02, F03, F05 · fixes P2 |

## Goal
Replace the current `Header` with the HUD: top bar (wordmark, CTA, language, menu), side nav rail and a full-screen overlay on mobile — with anchor navigation that moves focus correctly.

## Scope
- **`Hud` (top)**: wordmark (logo/name, translated `aria-label` "back to top"), **CTA** button (book/talk — decision D5; hidden < 900 px), **reused** `LanguageSelector` (restyle it in the HUD; keep `onOpenChange` if still useful), **Menu** button (< 900 px only). `hud-fade` gradients (112 px) top/bottom.
- **`NavRail`**: 6 links (`data-nav`, `href="#home|about|work|skills|journey|contact"`), labels from `Hud.nav.*`; fixed on the right on desktop; `aria-current="true"` on the active one (the value comes from the T08 hook — in this task, use a stub/simple `useActiveSection`).
- **Mobile menu (< 900 px)**: `html.nav-open` opens a full-screen overlay (14 px blur); the button toggles `Menu`↔`Close` with `aria-expanded`; on open: `lockScroll()`, focus the 1st link; `Esc` closes and returns focus to the button; clicking a link closes the menu. Respect `inert`/focus trap if feasible.
- **Anchors (F05)**: delegation on `a[href^="#"]`: `preventDefault`, `scroll.to(target)`, when done `tabindex=-1` + `focus({preventScroll:true})` and `history.replaceState(null,'', '#id')`. Close the menu before scrolling.
- **i18n**: fix the hard-coded "contact" label (P2) → `Hud.nav.contact`.
- Remove `NavbarLink.tsx` and `react-scroll` from `Header` (the dependency leaves in T36).

## Out of scope
Locator (T08), sound control (T29), new section ids (the sections are built in T10–T13; use the contract ids from `src/lib/contract.ts` even if those sections do not exist yet).

## Acceptance criteria
- [x] Desktop: nav rail visible; clicking scrolls smoothly (≈ 2.2 s) to the section, focuses the title/section and updates the hash.
- [x] Mobile (390 px): Menu button opens the overlay; `Esc` closes it; focus returns to the button; page scroll stays locked while open.
- [x] 100% keyboard navigation (Tab/Shift+Tab/Enter/Esc); targets ≥ 48 px (overlay links 52 px).
- [x] Language switch works without losing the route/hash.
- [x] Labels in pt and en; no hard-coded strings.
- [x] No `react-scroll` imported in the HUD; no console errors.

## Technical notes
- `aria-current` with the string `"true"` only on the active item.
- The overlay must not cover the Menu button (HUD z-index above the overlay: `.nav-open .hud-top {z-index:65}`).

## Reading
`.claude/docs/REFERENCE-ANALYSIS.md` F02, F03, F05, F35 · `.claude/docs/ARCHITECTURE.md` §4.

## Implementation notes (done 2026-11-23)
- `Hud` is a Server Component; `MenuToggle`, `NavRail` and `LanguageSelector` are client islands. `AnchorController` does the delegated `a[href^="#"]` handling (it ignores `#case-*`, which `CaseDialogs` owns) and closes the menu **synchronously** before scrolling so the lock is already released.
- Mobile menu: `html.nav-open`, `aria-expanded`, `Esc` + focus return to the button, background `main`/`footer` get `inert`, closes when the viewport grows past 900px. Overlay links 52px, Menu button 48px.
- **Language switch + hash (found in testing):** next-intl always navigates to a *prefixed* URL when the locale changes; for the default locale the proxy then redirects `/en` → `/`, and the redirect drops `#hash` (pt→en lost it; en→pt did not). `LanguageSelector` stashes the hash in `sessionStorage` before `router.replace(..., { scroll: false })` and restores it after the remount. (Module state was rejected by `react-hooks/globals`.)
- `onOpenChange` was removed from `LanguageSelector` (nothing needs it now). The old `Header`, `NavbarLink` are deleted; `react-scroll` is no longer imported anywhere (the package leaves in T36).
- Not covered: Shift+Tab was not exercised explicitly; Tab/Enter/Esc were.

## Update (2026-11-24) — desktop rail: bare ticks, labels rise in on hover
- **No pane, ever.** The T33 pane (blurred dark background + border) is gone at ≥ 900px, resting and hovered: the rail is ticks and text straight over the scene. The `ul` padding was widened by the old border (7px 11px) so the ticks did not move.
- ≥ 900px with a mouse (`@media (hover: hover) and (pointer: fine)`) the labels (`.index`, `.name`) rest at `opacity: 0`, shifted down 28px, so only the section ticks show. Hovering the rail — or keyboard focus on a link in it (`:has(a:focus-visible)`, so a click that leaves focus behind does not pin it open) — brings them in like body copy arrives (`RevealController`): opacity 0→1 and a rise from 28px below, **1.1s `--ease-out-expo`, 0.07s stagger per item** (`--i`, set inline on each `li`). Leaving is the faster reverse: 0.45s ease-in, 0.03s stagger.
- Only `opacity` and `transform` change: nothing reflows, the labels keep their box (the hover area is the whole rail) and screen readers still read them.
- **Reduced motion:** a plain 0.2s fade — no travel and no stagger. **Touch / no-hover ≥ 900px** (a tablet in landscape): labels always visible, as before. **< 900px:** the full-screen overlay is unchanged.
- **Legibility without a pane (T33):** measured over the live scene, the bare labels failed AA (54 of 132 below 4.5:1, worst 2.93:1). Fixed with a dark `text-shadow` halo and a brighter idle colour (`--rail-idle`, `--star` at 86%, instead of `--muted`); hover and the active item stay `--star`. Result: all 132 rail labels (6 × 2 per station, 11 stations) and the 380 text elements of the whole page pass AA.
- **Auditing it:** the labels are `opacity: 0` at rest, so `scripts/contrast-audit.mjs` skips them; run it with `--hover-rail` to hold the pointer over the rail. The script strips text-shadow to measure the bare scene, except on the rail's labels (their halo is part of the design). The script also used to skip, silently, any text whose computed colour was `color(srgb …)` (what `color-mix()` produces): it now parses it and reports anything it cannot read.
