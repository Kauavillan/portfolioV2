import { useTranslations } from "next-intl";
import { ATTR, attr } from "@lib/contract";
import type { ProjectApp } from "@data/index";
import { visible } from "@/utils/content";
import Button from "@components/items/Button";
import styles from "@styles/Work.module.scss";

interface WorkAppProps {
  app: ProjectApp;
  /** DOM id of the app's `<h3>`: the article is labelled by it. */
  titleId: string;
}

/**
 * Everything the Work article says about one app: name, kind, lead, stack and
 * the buttons. A project with one app renders it straight into the article; a
 * project that groups several renders one per app inside the switch's panels.
 */
export default function WorkApp({ app, titleId }: WorkAppProps) {
  const t = useTranslations("Work");
  const { links } = app;
  // A stack that is still a TODO(content) placeholder is hidden in production: no empty list.
  const stack = visible(app.stack);

  return (
    <>
      <h3 id={titleId} className="h-project" {...attr(ATTR.reveal)}>
        {app.name}
      </h3>
      <p className={styles.kind} {...attr(ATTR.reveal)}>
        {t(`projects.${app.id}.kind`)}
      </p>
      <p className="lead" {...attr(ATTR.reveal)}>
        {t(`projects.${app.id}.lead`)}
      </p>

      {stack.length > 0 ? (
        <ul className={styles.stack} aria-label={t("stack")} {...attr(ATTR.reveal)}>
          {stack.map((tech) => (
            <li key={tech} className="chip">
              {tech}
            </li>
          ))}
        </ul>
      ) : null}

      <div className={styles.actions} {...attr(ATTR.reveal)}>
        <Button variant="solar" text={t("openCase")} {...attr(ATTR.openCase, app.id)} />
        {links.website ? (
          <Button quiet link={links.website} text={t("website")} icon="redirect" />
        ) : null}
        {links.github ? (
          <Button quiet link={links.github} text={t("source")} icon="github" />
        ) : null}
        {links.appStore ? (
          <Button quiet link={links.appStore} text={t("appStore")} icon="appStore" />
        ) : null}
        {links.playStore ? (
          <Button quiet link={links.playStore} text={t("playStore")} icon="googlePlay" />
        ) : null}
      </div>
    </>
  );
}
