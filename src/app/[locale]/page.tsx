import { notFound } from "next/navigation";
import { hasLocale } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { routing } from "@/i18n/routing";
import CaseDialogs from "@components/case/CaseDialogs";
import About from "@components/sections/About";
import Contact from "@components/sections/Contact";
import Hero from "@components/sections/Hero";
import Journey from "@components/sections/Journey";
import Skills from "@components/sections/Skills";
import Work from "@components/sections/Work";
import Footer from "@components/shell/Footer";
import JsonLd from "@components/shell/JsonLd";
import Hud from "@components/shell/Hud";
import Locator from "@components/shell/Locator";
import NavRail from "@components/shell/NavRail";
import SoundControl from "@components/sound/SoundControl";

export default async function Home({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);

  return (
    <>
      <JsonLd locale={locale} />
      <Hud />
      <NavRail />
      <Locator />
      <SoundControl />
      <main id="main" tabIndex={-1}>
        <Hero />
        <About />
        <Work />
        <Skills />
        <Journey />
        <Contact />
      </main>
      <Footer />
      <CaseDialogs />
    </>
  );
}
