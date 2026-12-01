import { describe, expect, it } from "vitest";
import {
  SPRING_DAMPING,
  SPRING_STIFFNESS,
  createSpring,
  isSettled,
  stepSpring,
} from "@world/util/spring";
import {
  STACK_GAP,
  STACK_SCALE,
  focusOf,
  nearestSlot,
  slotYs,
  yAt,
} from "@world/scenes/artifacts/stack-layout";

// The selection frame of a pass with several apps is driven by a spring and a
// fractional slot index. Both are pure, so the motion can be asserted without a GPU.

/** Runs the spring at 60 fps for `seconds`, returning every position. */
function run(target: number, seconds: number, start = 0): number[] {
  const spring = createSpring(start);
  const out: number[] = [];
  for (let t = 0; t < seconds; t += 1 / 60) {
    stepSpring(spring, target, 1 / 60);
    out.push(spring.value);
  }
  return out;
}

describe("stepSpring", () => {
  it("is underdamped: it arrives, overshoots a little, and settles on the target", () => {
    const damping = SPRING_DAMPING / (2 * Math.sqrt(SPRING_STIFFNESS));
    expect(damping).toBeGreaterThan(0.4);
    expect(damping).toBeLessThan(1);

    const path = run(1, 3);
    const peak = Math.max(...path);
    expect(peak).toBeGreaterThan(1); // a visible settle, not a dead stop
    expect(peak).toBeLessThan(1.15); // but never a wobble
    expect(path.at(-1)).toBeCloseTo(1, 3);
  });

  it("is mostly there within half a second, so the switch feels immediate", () => {
    const path = run(1, 0.5);
    expect(path.at(-1)!).toBeGreaterThan(0.85);
  });

  it("moves in both directions", () => {
    expect(run(0, 3, 1).at(-1)).toBeCloseTo(0, 3);
  });

  it("stays finite however long the frame is (a stalled tab)", () => {
    const spring = createSpring(0);
    for (const dt of [0.5, 5, 60, 1e6]) {
      stepSpring(spring, 1, dt);
      expect(Number.isFinite(spring.value)).toBe(true);
      expect(Number.isFinite(spring.velocity)).toBe(true);
      expect(Math.abs(spring.value)).toBeLessThan(10);
    }
  });

  it("does nothing for a frame with no time (a reduced-motion redraw)", () => {
    const spring = createSpring(0.25);
    stepSpring(spring, 1, 0);
    stepSpring(spring, 1, -1);
    stepSpring(spring, 1, Number.NaN);
    expect(spring).toEqual({ value: 0.25, velocity: 0 });
  });

  it("lands at once, with no velocity left, when motion is reduced", () => {
    const spring = { value: 0.3, velocity: 4 };
    stepSpring(spring, 1, 1 / 60, true);
    expect(spring).toEqual({ value: 1, velocity: 0 });
  });

  it("reports when it can stop simulating", () => {
    expect(isSettled(createSpring(1), 1)).toBe(true);
    expect(isSettled(createSpring(0), 1)).toBe(false);
    expect(isSettled({ value: 1, velocity: 2 }, 1)).toBe(false);
    const spring = createSpring(0);
    for (let i = 0; i < 60 * 4; i++) stepSpring(spring, 1, 1 / 60);
    expect(isSettled(spring, 1)).toBe(true);
  });
});

describe("stack layout", () => {
  const HEIGHT = 14;
  const ys = slotYs(2, HEIGHT, STACK_SCALE, STACK_GAP);

  it("puts the first app on top and centres the column on the origin", () => {
    expect(ys[0]).toBeGreaterThan(ys[1]);
    expect(ys[0] + ys[1]).toBeCloseTo(0, 10);
    expect(slotYs(1, HEIGHT, 1, STACK_GAP)).toEqual([0]);
    expect(slotYs(3, HEIGHT, STACK_SCALE, STACK_GAP)[1]).toBeCloseTo(0, 10);
  });

  it("leaves a gap between two cards that is never negative", () => {
    const cardHeight = HEIGHT * STACK_SCALE;
    expect(ys[0] - ys[1] - cardHeight).toBeCloseTo(STACK_GAP, 10);
  });

  it("keeps the whole column inside what the camera sees (about ±20 units at the station)", () => {
    const top = ys[0] + (HEIGHT * STACK_SCALE) / 2;
    expect(top).toBeLessThan(12);
  });

  it("interpolates between slots, and carries on past the ends so an overshoot is visible", () => {
    expect(yAt(ys, 0)).toBeCloseTo(ys[0], 10);
    expect(yAt(ys, 1)).toBeCloseTo(ys[1], 10);
    expect(yAt(ys, 0.5)).toBeCloseTo(0, 10);
    expect(yAt(ys, 1.1)).toBeLessThan(ys[1]);
    expect(yAt(ys, -0.1)).toBeGreaterThan(ys[0]);
    expect(yAt([3], 0.7)).toBe(3);
    expect(yAt([], 0)).toBe(0);
  });

  it("gives focus 1 on the selected slot, 0 one slot away, and sums to 1 in between", () => {
    expect(focusOf(0, 0)).toBe(1);
    expect(focusOf(1, 0)).toBe(0);
    for (const pos of [0, 0.25, 0.5, 0.9, 1]) {
      expect(focusOf(0, pos) + focusOf(1, pos)).toBeCloseTo(1, 10);
    }
    expect(focusOf(0, 1.1)).toBe(0); // an overshoot never gives negative focus
    expect(focusOf(1, 1.1)).toBeCloseTo(0.9, 10);
  });

  it("snaps a fractional selection to a real slot, clamped to the stack", () => {
    expect(nearestSlot(2, 0.4)).toBe(0);
    expect(nearestSlot(2, 0.6)).toBe(1);
    expect(nearestSlot(2, 7)).toBe(1);
    expect(nearestSlot(2, -3)).toBe(0);
    expect(nearestSlot(1, 5)).toBe(0);
  });
});
