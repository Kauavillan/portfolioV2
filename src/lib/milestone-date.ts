/**
 * A milestone date is `YYYY-MM`, or just `YYYY` when the month is not known.
 * Formatted in UTC so the visitor's time zone can't shift a calendar month.
 */
export function formatMilestoneDate(date: string, locale: string): string {
  const yearOnly = /^\d{4}$/.test(date);
  const when = new Date(`${yearOnly ? `${date}-01` : date}-01T00:00:00Z`);
  return new Intl.DateTimeFormat(
    locale,
    yearOnly
      ? { year: "numeric", timeZone: "UTC" }
      : { month: "short", year: "numeric", timeZone: "UTC" }
  ).format(when);
}
