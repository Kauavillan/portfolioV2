import { describe, expect, it } from "vitest";
import {
  FLY_FIRST_VISIT_S,
  FLY_RETURN_VISIT_S,
  LETTER_STAGGER_S,
  WATCHDOG_MS,
  WORLD_WAIT_MS,
  isSkipKey,
  planIntro,
  shouldPlayIntro,
} from "@lib/intro";

describe("shouldPlayIntro", () => {
  it("plays only at the very top, with no hash", () => {
    expect(shouldPlayIntro({ hash: "", scrollY: 0 })).toBe(true);
    expect(shouldPlayIntro({ hash: "", scrollY: 39 })).toBe(true);
    expect(shouldPlayIntro({ hash: "", scrollY: 40 })).toBe(false);
    expect(shouldPlayIntro({ hash: "#work", scrollY: 0 })).toBe(false);
    expect(shouldPlayIntro({ hash: "#case-qrypt", scrollY: 0 })).toBe(false);
  });
});

describe("planIntro", () => {
  it("flies longer on a first visit than on a return visit", () => {
    expect(planIntro({ firstVisit: true, hasWorld: true }).fly).toBe(FLY_FIRST_VISIT_S);
    expect(planIntro({ firstVisit: false, hasWorld: true }).fly).toBe(FLY_RETURN_VISIT_S);
    expect(FLY_FIRST_VISIT_S).toBeGreaterThan(FLY_RETURN_VISIT_S);
  });
  it("has no fly-in without a world and starts the text at once", () => {
    const plan = planIntro({ firstVisit: true, hasWorld: false });
    expect(plan.fly).toBe(0);
    expect(plan.lettersAt).toBe(0.25);
  });
  it("starts the name ≈ 45 % into the flight (at least .5 s) and the items after the letters", () => {
    const plan = planIntro({ firstVisit: true, hasWorld: true });
    expect(plan.lettersAt).toBeCloseTo(FLY_FIRST_VISIT_S * 0.45, 10);
    expect(plan.itemsAt).toBeGreaterThan(plan.lettersAt + LETTER_STAGGER_S * 4);
  });
  it("is over well before the watchdog", () => {
    const { fly, itemsAt } = planIntro({ firstVisit: true, hasWorld: true });
    expect((fly + itemsAt + 3) * 1000).toBeLessThan(WATCHDOG_MS);
    expect(WORLD_WAIT_MS).toBeLessThan(WATCHDOG_MS);
  });
});

describe("isSkipKey", () => {
  it("skips on any key except Tab and bare modifiers", () => {
    for (const key of ["Enter", " ", "Escape", "a", "ArrowDown"]) expect(isSkipKey(key)).toBe(true);
    for (const key of ["Tab", "Shift", "Control", "Alt", "Meta", "CapsLock"]) expect(isSkipKey(key)).toBe(false);
  });
});
