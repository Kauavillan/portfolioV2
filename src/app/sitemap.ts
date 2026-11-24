import type { MetadataRoute } from "next";
import { SITE_LOCALES, localeAlternates, localeUrl, resolveSiteUrl } from "@lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  const origin = resolveSiteUrl();
  const languages = localeAlternates(origin);
  const lastModified = new Date();
  return SITE_LOCALES.map((locale) => ({
    url: localeUrl(locale, origin),
    lastModified,
    changeFrequency: "monthly",
    priority: locale === "en" ? 1 : 0.9,
    alternates: { languages },
  }));
}
