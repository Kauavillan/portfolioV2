"use client";

import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
} from "react";
import { useLocale, useTranslations } from "next-intl";
import { routing } from "@/i18n/routing";
import { usePathname, useRouter } from "@/i18n/navigation";
import {
  NAVIGATE_AFTER_MS,
  SLIDE_MS,
  SWITCH_STASH_KEY,
  localeIndex,
  parseStash,
  resolveSelected,
  serializeStash,
  type PendingLocale,
} from "@lib/language-switch";
import { REDUCED_MOTION_QUERY } from "@lib/motion";
import styles from "@styles/LanguageSwitch.module.scss";

/**
 * Each language is named in itself (and announced with its own `lang`). The
 * accessible name starts with the visible code ("PT, Português"): WCAG 2.5.3
 * (Label in Name) needs it for voice control — "click PT" must find the button.
 */
const NATIVE_NAMES: Record<string, string> = { en: "English", pt: "Português" };

function stashSwitch(hash: string, focus: boolean) {
  try {
    sessionStorage.setItem(
      SWITCH_STASH_KEY,
      serializeStash({ hash, focus, at: Date.now() }),
    );
  } catch {
    /* storage unavailable (private mode, blocked): nothing is restored */
  }
}

function takeStash() {
  let raw: string | null = null;
  try {
    raw = sessionStorage.getItem(SWITCH_STASH_KEY);
    sessionStorage.removeItem(SWITCH_STASH_KEY);
  } catch {
    /* see stashSwitch */
  }
  return parseStash(raw, Date.now());
}

/**
 * Segmented language switch: every language is always visible and the control
 * never changes size, so nothing next to it moves. A thumb slides under the
 * labels with `transform` only (no layout, no paint of the neighbours).
 *
 * Switching keeps the route AND the `#hash`, does not jump the scroll position,
 * and waits for the thumb to land before navigating: the locale change remounts
 * the page (and this control), so the new instance starts where the old stopped.
 *
 * Why the hash is stashed: next-intl always navigates to a PREFIXED url when the
 * locale changes (`/en#work`); for the default locale the proxy then redirects
 * `/en` → `/`, and that redirect drops the `#hash`. The stash lives in
 * `sessionStorage` because it must survive the remount; it also remembers that
 * the switch came from the keyboard, so focus is not lost with the old buttons.
 */
export default function LanguageSwitch() {
  const t = useTranslations("Hud");
  const currentLocale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const rootRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<number | undefined>(undefined);
  const [pending, setPending] = useState<PendingLocale | null>(null);

  const locales = routing.locales;
  const selected = resolveSelected(currentLocale, pending);

  // After a switch: put the hash back and, for keyboard users, the focus.
  useEffect(() => {
    const { hash, focus } = takeStash();
    if (hash && window.location.hash !== hash) {
      const { pathname: path, search } = window.location;
      history.replaceState(null, "", `${path}${search}${hash}`);
    }
    if (focus) {
      rootRef.current
        ?.querySelector<HTMLButtonElement>('[aria-current="true"]')
        ?.focus({ preventScroll: true });
    }
  }, [currentLocale]);

  // A navigation still waiting for the thumb must not fire after unmount.
  useEffect(() => () => window.clearTimeout(timerRef.current), []);

  const handlePress = (locale: string, event: MouseEvent<HTMLButtonElement>) => {
    if (locale === selected) return;
    window.clearTimeout(timerRef.current);
    setPending({ from: currentLocale, to: locale });
    // Pressed back to where it was before the navigation started: just slide home.
    if (locale === currentLocale) return;

    const fromKeyboard = event.detail === 0; // Enter/Space fire a click with no click count
    const wait = window.matchMedia(REDUCED_MOTION_QUERY).matches ? 0 : NAVIGATE_AFTER_MS;
    timerRef.current = window.setTimeout(() => {
      // Read now, not at press time: the hash follows the section being read.
      const { hash } = window.location;
      stashSwitch(hash, fromKeyboard);
      router.replace(`${pathname}${hash}`, { locale, scroll: false });
    }, wait);
  };

  const style = {
    "--count": locales.length,
    "--i": localeIndex(locales, selected),
    "--slide": `${SLIDE_MS}ms`,
  } as CSSProperties;

  return (
    <div
      ref={rootRef}
      role="group"
      aria-label={t("language.label")}
      className={styles.root}
      style={style}
    >
      <span className={styles.thumb} aria-hidden="true" />
      {locales.map((locale) => (
        <button
          key={locale}
          type="button"
          lang={locale}
          aria-label={`${locale.toUpperCase()}, ${NATIVE_NAMES[locale] ?? locale}`}
          aria-current={locale === selected ? "true" : undefined}
          className={styles.option}
          onClick={(event) => handlePress(locale, event)}
        >
          {locale.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
