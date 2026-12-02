"use client";

import { useTranslations } from "next-intl";
import { caseTitleId } from "@lib/contract";
import type { ProjectApp } from "@data/index";
import { visible, isVisible } from "@/utils/content";
import Button from "@components/items/Button";
import Picture from "@components/items/Picture";
import styles from "@styles/Case.module.scss";

/**
 * The body of a case file for one app: image, title, the problem / role / features /
 * challenges / outcomes blocks, the stack and the links. A project with one app has
 * one of these in its `<dialog>`; a project that groups several has one per app, and
 * only the selected one is shown.
 */
export default function CaseApp({ app }: { app: ProjectApp }) {
  const t = useTranslations("Case");
  const tw = useTranslations("Work");
  const { id, links } = app;

  const list = (key: "features" | "challenges" | "outcomes") =>
    visible(t.raw(`${id}.${key}`) as string[]);
  const problem = t(`${id}.problem`);
  const role = t(`${id}.role`);
  const features = list("features");
  const challenges = list("challenges");
  const outcomes = list("outcomes");
  const stack = visible(app.stack);

  return (
    <>
      {app.image ? (
        <figure className={styles.media}>
          <Picture
            image={app.image}
            alt={t(`${id}.imageAlt`)}
            sizes="(max-width: 900px) 100vw, 880px"
          />
        </figure>
      ) : null}

      <h2 id={caseTitleId(id)} className="h-project">
        {app.name}
      </h2>
      <p className={`lead ${styles.lead}`}>{tw(`projects.${id}.lead`)}</p>

      <div className={styles.grid}>
        {isVisible(problem) ? (
          <section className={styles.block}>
            <h3>{t("ui.problem")}</h3>
            <p>{problem}</p>
          </section>
        ) : null}
        {isVisible(role) ? (
          <section className={styles.block}>
            <h3>{t("ui.role")}</h3>
            <p>{role}</p>
          </section>
        ) : null}
        {features.length > 0 ? (
          <section className={styles.block}>
            <h3>{t("ui.features")}</h3>
            <ul>
              {features.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>
        ) : null}
        {challenges.length > 0 ? (
          <section className={styles.block}>
            <h3>{t("ui.challenges")}</h3>
            <ul>
              {challenges.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>

      {outcomes.length > 0 ? (
        <section className={`${styles.block} ${styles.wide}`}>
          <h3>{t("ui.outcomes")}</h3>
          <ul>
            {outcomes.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>
      ) : null}

      {stack.length > 0 ? (
        <section className={`${styles.block} ${styles.wide}`}>
          <h3>{t("ui.stack")}</h3>
          <ul className={styles.stack}>
            {stack.map((tech) => (
              <li key={tech} className="chip">
                {tech}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className={styles.actions}>
        {links.website ? (
          <Button variant="solar" link={links.website} text={tw("website")} icon="redirect" />
        ) : null}
        {links.github ? <Button link={links.github} text={tw("source")} icon="github" /> : null}
        {links.appStore ? (
          <Button link={links.appStore} text={tw("appStore")} icon="appStore" />
        ) : null}
        {links.playStore ? (
          <Button link={links.playStore} text={tw("playStore")} icon="googlePlay" />
        ) : null}
      </div>
    </>
  );
}
