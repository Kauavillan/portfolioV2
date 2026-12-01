import { useTranslations } from "next-intl";
import {
  ATTR,
  attr,
  projectArticleId,
  projectStation,
} from "@lib/contract";
import { getArchiveProjects, getFeaturedProjects, getProjectApps } from "@data/index";
import AppPanels from "@components/items/AppPanels";
import Button from "@components/items/Button";
import Region from "./Region";
import SectionHeader from "./SectionHeader";
import WorkApp from "./WorkApp";
import styles from "@styles/Work.module.scss";

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * 03 · Work. The section (`#work`) is the header; each featured project is its
 * own full-screen `article` (= one camera station, `project:<id>`) and the
 * archive closes the block. All of it is driven by `src/data`.
 */
export default function Work() {
  const t = useTranslations("Work");
  const featured = getFeaturedProjects();
  const archive = getArchiveProjects();

  return (
    <>
      <Region id="work" headingId="work-title">
        <SectionHeader
          id="work"
          headingId="work-title"
          title={t("title", { count: featured.length })}
          lead={t("lead")}
        />
      </Region>

      {featured.map((project, i) => {
        const articleId = projectArticleId(project.id);
        const apps = getProjectApps(project);
        // The first app is the project itself, so its title keeps the project's id;
        // a variant's is named after it. The article is labelled by all of them.
        const titleIdOf = (appId: string) =>
          appId === project.id ? `${articleId}-title` : `${articleId}-${appId}-title`;
        return (
          <article
            key={project.id}
            id={articleId}
            className={`region ${styles.station}`}
            aria-labelledby={apps.map((app) => titleIdOf(app.id)).join(" ")}
            {...attr(ATTR.station, projectStation(project.id))}
          >
            <div className="region-inner" {...attr(ATTR.revealScope)}>
              <p className="label" {...attr(ATTR.reveal)}>
                {pad(i + 1)} / {pad(featured.length)} · {t(`types.${project.type}`)}
              </p>
              {apps.length > 1 ? (
                <AppPanels
                  projectId={project.id}
                  label={t("variants.label")}
                  apps={apps.map(({ id, name }) => ({ id, name }))}
                  panels={Object.fromEntries(
                    apps.map((app) => [app.id, <WorkApp key={app.id} app={app} titleId={titleIdOf(app.id)} />]),
                  )}
                />
              ) : (
                <WorkApp app={apps[0]} titleId={titleIdOf(project.id)} />
              )}
            </div>
          </article>
        );
      })}

      {archive.length > 0 ? (
        <div className={`region ${styles.archive}`}>
          <div className="region-inner" {...attr(ATTR.revealScope)}>
            <h3 className="label" {...attr(ATTR.reveal)}>
              {t("archive.title")}
            </h3>
            <ul className={styles.archiveList}>
              {archive.map((project) => {
                const href = project.links.website ?? project.links.github;
                return (
                  <li key={project.id} className={styles.archiveItem} {...attr(ATTR.reveal)}>
                    <div>
                      <h4>{project.name}</h4>
                      <p>{t(`projects.${project.id}.lead`)}</p>
                    </div>
                    {href ? (
                      <Button
                        quiet
                        link={href}
                        text={project.links.website ? t("website") : t("source")}
                        icon={project.links.website ? "redirect" : "github"}
                      />
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      ) : null}
    </>
  );
}
