import { JetBrains_Mono, Manrope, Unbounded } from "next/font/google";
import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { NextIntlClientProvider, hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { routing } from "@/i18n/routing";
import { PRE_HYDRATION_SCRIPT } from "@lib/pre-hydration";
import {
  INK,
  OG_LOCALE,
  SITE_LOCALES,
  hreflangMap,
  localeUrl,
  ogImagePath,
  resolveSiteUrl,
} from "@lib/site";
import commonUrls from "@utils/commonUrls";
import AnchorController from "@controllers/AnchorController";
import Intro from "@controllers/Intro";
import RevealController from "@controllers/RevealController";
import WorldCanvas from "@controllers/WorldCanvas";
import ScrollProvider from "@controllers/ScrollProvider";
import SoundProvider from "@controllers/SoundProvider";
import SkipLink from "@components/shell/SkipLink";
import WorldSlot from "@components/shell/WorldSlot";
import "@/styles/globals.scss";

const fontDisplay = Unbounded({
  subsets: ["latin", "latin-ext"],
  variable: "--font-display",
  display: "swap",
});
const fontBody = Manrope({
  subsets: ["latin", "latin-ext"],
  variable: "--font-body",
  display: "swap",
});
const fontMono = JetBrains_Mono({
  subsets: ["latin", "latin-ext"],
  variable: "--font-mono",
  display: "swap",
});

type LayoutProps = { params: Promise<{ locale: string }> };

// Static rendering: `/` (en) and `/pt` are generated at build time.
export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

/** Browser UI colour = `--ink` (the page is always dark). */
export const viewport: Viewport = {
  themeColor: INK,
  colorScheme: "dark",
};

export async function generateMetadata({
  params,
}: LayoutProps): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  const t = await getTranslations({ locale, namespace: "Meta" });

  const origin = resolveSiteUrl();
  const url = localeUrl(locale, origin);
  const title = t("title");
  const description = t("description");
  const image = {
    url: ogImagePath(locale),
    width: 1200,
    height: 630,
    alt: title,
  };

  return {
    metadataBase: new URL(origin),
    title,
    description,
    applicationName: t("siteName"),
    authors: [{ name: t("siteName"), url: commonUrls.githubProfile }],
    creator: t("siteName"),
    alternates: { canonical: url, languages: hreflangMap(origin) },
    openGraph: {
      type: "website",
      siteName: t("siteName"),
      title,
      description,
      url,
      locale: OG_LOCALE[locale],
      alternateLocale: SITE_LOCALES.filter((l) => l !== locale).map(
        (l) => OG_LOCALE[l]
      ),
      images: [image],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [image],
    },
  };
}

export default async function RootLayout({
  children,
  params,
}: Readonly<{ children: React.ReactNode } & LayoutProps>) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);

  return (
    // `suppressHydrationWarning`: the pre-hydration script adds `motion` /
    // `is-intro` to <html> before React hydrates.
    <html
      lang={locale}
      className={`${fontDisplay.variable} ${fontBody.variable} ${fontMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: PRE_HYDRATION_SCRIPT }} />
      </head>
      <body>
        <NextIntlClientProvider>
          <ScrollProvider>
            <SoundProvider>
              <SkipLink />
              <WorldSlot />
              <Intro />
              {children}
              <AnchorController />
              <RevealController />
              <WorldCanvas />
            </SoundProvider>
          </ScrollProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
