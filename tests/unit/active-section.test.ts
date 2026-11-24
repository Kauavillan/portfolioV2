import { describe, expect, it } from "vitest";
import { ACTIVE_LINE, computeActiveIndex, computeProgress } from "@lib/active-section";

describe("computeActiveIndex (the 45 % rule)", () => {
  const vh = 1000;
  it("activates a section once its top crosses 45 % of the viewport", () => {
    expect(ACTIVE_LINE).toBe(0.45);
    expect(computeActiveIndex([-2000, -500, 450, 1400], vh)).toBe(2); // 450 is exactly on the line
    expect(computeActiveIndex([-2000, -500, 451, 1400], vh)).toBe(1);
  });
  it("picks the LAST section above the line", () => {
    expect(computeActiveIndex([-3000, -2000, -1000, -10], vh)).toBe(3);
  });
  it("falls back to the first section above the page / with no sections", () => {
    expect(computeActiveIndex([600, 1600], vh)).toBe(0);
    expect(computeActiveIndex([], vh)).toBe(0);
  });
});

describe("computeProgress", () => {
  it("runs from 0 to 1 over the scrollable distance", () => {
    expect(computeProgress(0, 5000, 1000)).toBe(0);
    expect(computeProgress(2000, 5000, 1000)).toBe(0.5);
    expect(computeProgress(4000, 5000, 1000)).toBe(1);
  });
  it("clamps overscroll and handles a page that does not scroll", () => {
    expect(computeProgress(-100, 5000, 1000)).toBe(0);
    expect(computeProgress(9000, 5000, 1000)).toBe(1);
    expect(computeProgress(50, 800, 1000)).toBe(0);
  });
});
