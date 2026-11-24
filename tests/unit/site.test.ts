import { describe, expect, it } from "vitest";
import {
  hreflangMap,
  localeAlternates,
  localePath,
  localeUrl,
  ogImagePath,
  resolveSiteUrl,
} from "@lib/site";
import { jsonLdString } from "@lib/json-ld";
import { routing } from "@/i18n/routing";

describe("resolveSiteUrl", () => {
  it("prefers NEXT_PUBLIC_SITE_URL and drops trailing slashes", () => {
    expect(
      resolveSiteUrl({ NEXT_PUBLIC_SITE_URL: "https://a.dev//", VERCEL_PROJECT_PRODUCTION_URL: "b.vercel.app" })
    ).toBe("https://a.dev");
  });
  it("falls back to the Vercel production domain, then to localhost", () => {
    expect(resolveSiteUrl({ VERCEL_PROJECT_PRODUCTION_URL: "b.vercel.app" })).toBe("https://b.vercel.app");
    expect(resolveSiteUrl({})).toBe("http://localhost:3000");
    expect(resolveSiteUrl({ NEXT_PUBLIC_SITE_URL: "  " })).toBe("http://localhost:3000");
  });
});

describe("locale URLs", () => {
  const origin = "https://a.dev";
  it("follows the router: default locale unprefixed, others prefixed", () => {
    expect(routing.defaultLocale).toBe("en");
    expect(routing.localePrefix).toBe("as-needed");
    expect(localePath("en")).toBe("/");
    expect(localePath("pt")).toBe("/pt");
    expect(localeUrl("en", origin)).toBe("https://a.dev/");
    expect(localeUrl("pt", origin)).toBe("https://a.dev/pt");
  });
  it("covers every routed locale, plus x-default → the default locale", () => {
    expect(Object.keys(localeAlternates(origin)).sort()).toEqual([...routing.locales].sort());
    expect(hreflangMap(origin)).toEqual({
      en: "https://a.dev/",
      pt: "https://a.dev/pt",
      "x-default": "https://a.dev/",
    });
  });
  it("has an OG image per locale", () => {
    expect(ogImagePath("pt")).toBe("/og/pt");
  });
});

describe("jsonLdString", () => {
  it("can never close the script tag", () => {
    const out = jsonLdString({ name: "</script><script>alert(1)</script><!--" });
    expect(out).not.toContain("<");
    expect(JSON.parse(out).name).toBe("</script><script>alert(1)</script><!--");
  });
});
