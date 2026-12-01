import { getTranslations } from "next-intl/server";
import { getFeaturedProjects, getProjectApps, SKILL_GROUPS } from "@data/index";
import commonUrls from "@utils/commonUrls";
import { jsonLdString } from "@lib/json-ld";
import { localeUrl, resolveSiteUrl, type SiteLocale } from "@lib/site";

function Script({ data }: { data: unknown }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: jsonLdString(data) }}
    />
  );
}

/**
 * Two structured-data blocks for the home page, in the page language:
 * the `Person` and the `ItemList` of selected work. Only public facts: name,
 * role, links and skills — no e-mail or phone (decision recorded in T30).
 */
export default async function JsonLd({ locale }: { locale: SiteLocale }) {
  const origin = resolveSiteUrl();
  const pageUrl = localeUrl(locale, origin);
  const personId = `${pageUrl}#person`;
  const meta = await getTranslations({ locale, namespace: "Meta" });
  const work = await getTranslations({ locale, namespace: "Work" });
  const projects = getFeaturedProjects();

  const person = {
    "@context": "https://schema.org",
    "@type": "Person",
    "@id": personId,
    name: meta("siteName"),
    jobTitle: meta("jobTitle"),
    description: meta("description"),
    url: pageUrl,
    inLanguage: locale,
    sameAs: [commonUrls.githubProfile, commonUrls.linkedinProfile],
    knowsAbout: SKILL_GROUPS.flatMap((g) => g.skills.map((s) => s.name)),
  };

  const itemList = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: work("title", { count: projects.length }),
    inLanguage: locale,
    // One entry per app: a project that groups two (Magipass + Saideira) lists both.
    itemListElement: projects
      .flatMap((project) => getProjectApps(project))
      .map((app, index) => ({
        "@type": "ListItem",
        position: index + 1,
        item: {
          "@type": "CreativeWork",
          name: app.name,
          description: work(`projects.${app.id}.lead`),
          url: app.links.website ?? app.links.appStore ?? app.links.github ?? pageUrl,
          author: { "@id": personId },
        },
      })),
  };

  return (
    <>
      <Script data={person} />
      <Script data={itemList} />
    </>
  );
}
