import { describe, expect, it } from "vitest";
import { formatMilestoneDate } from "@lib/milestone-date";

describe("formatMilestoneDate", () => {
  it("shows month and year for a YYYY-MM date", () => {
    expect(formatMilestoneDate("2022-04", "en")).toBe("Apr 2022");
    expect(formatMilestoneDate("2022-04", "pt")).toMatch(/abr.*2022/i);
  });

  it("shows only the year when the month is not known", () => {
    expect(formatMilestoneDate("2020", "en")).toBe("2020");
    expect(formatMilestoneDate("2020", "pt")).toBe("2020");
  });

  it("is not shifted by the time zone at a month boundary", () => {
    expect(formatMilestoneDate("2024-03", "en")).toBe("Mar 2024");
    expect(formatMilestoneDate("2023-01", "en")).toBe("Jan 2023");
  });
});
