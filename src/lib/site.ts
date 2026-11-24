// Where the site lives and how each locale is addressed. Pure (no Next imports)
// so metadata, sitemap, robots, JSON-LD and the OG route share one definition.

export const SITE_LOCALES = ["en", "pt"] as const;
export type SiteLocale = (typeof SITE_LOCALES)[number];

/** Must match `routing.defaultLocale` / `localePrefix: "as-needed"` (src/i18n/routing.ts). */
export const DEFAULT_LOCALE: SiteLocale = "en";

/** Open Graph locale codes. */
export const OG_LOCALE: Record<SiteLocale, string> = {
  en: "en_US",
  pt: "pt_BR",
};

/** Brand colour of the page (`--ink`): browser UI, PWA splash and OG background. */
export const INK = "#06070e";

type Env = Record<string, string | undefined>;

/**
 * Canonical origin, without a trailing slash.
 * `NEXT_PUBLIC_SITE_URL` wins; on Vercel the production domain is a fallback;
 * locally it is `http://localhost:3000`.
 */
export function resolveSiteUrl(env: Env = process.env): string {
  const explicit = env.NEXT_PUBLIC_SITE_URL?.trim();
  const vercel = env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  const raw = explicit || (vercel ? `https://${vercel}` : "http://localhost:3000");
  return raw.replace(/\/+$/, "");
}

export function isSiteLocale(value: string): value is SiteLocale {
  return (SITE_LOCALES as readonly string[]).includes(value);
}

/** `/` for the default locale, `/pt` for the others (as-needed prefix). */
export function localePath(locale: SiteLocale): string {
  return locale === DEFAULT_LOCALE ? "/" : `/${locale}`;
}

/** Absolute URL of the home page in `locale`. */
export function localeUrl(locale: SiteLocale, origin: string = resolveSiteUrl()): string {
  return locale === DEFAULT_LOCALE ? `${origin}/` : `${origin}/${locale}`;
}

/** Every locale → its home URL (what a sitemap `alternates` lists). */
export function localeAlternates(origin: string = resolveSiteUrl()): Record<SiteLocale, string> {
  return Object.fromEntries(
    SITE_LOCALES.map((l) => [l, localeUrl(l, origin)])
  ) as Record<SiteLocale, string>;
}

/** hreflang map: every locale plus `x-default` (the default locale). */
export function hreflangMap(origin: string = resolveSiteUrl()): Record<string, string> {
  return { ...localeAlternates(origin), "x-default": localeUrl(DEFAULT_LOCALE, origin) };
}

/** Per-locale Open Graph image (rendered by `app/og/[locale]/route.tsx`). */
export function ogImagePath(locale: SiteLocale): string {
  return `/og/${locale}`;
}
