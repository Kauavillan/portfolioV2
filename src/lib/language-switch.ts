/**
 * Pure logic of the language switch (`components/items/LanguageSwitch.tsx`).
 * No DOM, no React: the component owns the effects, this owns the decisions.
 */

/**
 * The thumb glides for this long (CSS `transition-duration`, passed to the
 * stylesheet as `--slide`). Easing is ease-out-expo, so the last few pixels
 * take most of the time: by `NAVIGATE_AFTER_MS` the thumb is visually at rest.
 */
export const SLIDE_MS = 450;

/**
 * Changing the locale remounts the whole page (the `[locale]` segment changes),
 * and the control with it. Navigating only after the thumb has landed means the
 * new instance starts exactly where the old one stopped — the slide is never
 * cut in half, so there is nothing to "jump".
 */
export const NAVIGATE_AFTER_MS = 360;

/** A stash older than this belongs to a switch that never completed: ignore it. */
export const STASH_MAX_AGE_MS = 10_000;

/** `sessionStorage` key that carries state across the remount. */
export const SWITCH_STASH_KEY = "kvn:lang-switch";

/** A choice the visitor made that the router has not committed yet. */
export type PendingLocale = { from: string; to: string };

/**
 * The locale the control SHOWS as selected: the one just pressed while the
 * switch is in flight, otherwise the real one. A pending choice made from a
 * different locale than the current one is stale (the route changed under it)
 * and is dropped, so no effect has to reset it.
 */
export function resolveSelected(current: string, pending: PendingLocale | null): string {
  return pending && pending.from === current ? pending.to : current;
}

/** Position of `locale` among `locales` (0 when unknown, so the thumb never leaves the track). */
export function localeIndex(locales: readonly string[], locale: string): number {
  return Math.max(0, locales.indexOf(locale));
}

/** What survives the remount a locale change causes. */
export type SwitchStash = {
  /** The `#hash` to put back: the proxy's `/en` → `/` redirect drops it. */
  hash: string;
  /** The switch was made from the keyboard: hand focus to the new control. */
  focus: boolean;
  /** `Date.now()` when stashed. */
  at: number;
};

export const EMPTY_STASH: Omit<SwitchStash, "at"> = { hash: "", focus: false };

export function serializeStash(stash: SwitchStash): string {
  return JSON.stringify(stash);
}

/** Tolerant parse: garbage, a wrong shape or an expired stash all mean "nothing to restore". */
export function parseStash(raw: string | null, now: number): Omit<SwitchStash, "at"> {
  if (!raw) return EMPTY_STASH;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== "object" || value === null) return EMPTY_STASH;
    const { hash, focus, at } = value as Partial<SwitchStash>;
    if (typeof at !== "number" || now - at > STASH_MAX_AGE_MS || now < at) return EMPTY_STASH;
    return {
      hash: typeof hash === "string" && hash.startsWith("#") ? hash : "",
      focus: focus === true,
    };
  } catch {
    return EMPTY_STASH;
  }
}
