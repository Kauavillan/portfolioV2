import { useLocale, useTranslations } from "next-intl";
import { ATTR, attr } from "@lib/contract";
import { MILESTONES } from "@data/index";
import { formatMilestoneDate } from "@lib/milestone-date";
import Region from "./Region";
import SectionHeader from "./SectionHeader";
import styles from "@styles/Journey.module.scss";

/** 05 · Journey. Chronological timeline; `MILESTONES.length` feeds the 3D helix. */
export default function Journey() {
  const t = useTranslations("Journey");
  const locale = useLocale();

  return (
    <Region id="journey" headingId="journey-title">
      <SectionHeader id="journey" headingId="journey-title" title={t("title")} lead={t("lead")} />

      <ol className={styles.timeline}>
        {MILESTONES.map((m) => (
          <li key={m.id} className={styles.milestone} {...attr(ATTR.reveal)}>
            <time dateTime={m.date}>{formatMilestoneDate(m.date, locale)}</time>
            <h3>{t(`milestones.${m.id}.title`)}</h3>
            <p>{t(`milestones.${m.id}.text`)}</p>
          </li>
        ))}
      </ol>
    </Region>
  );
}
