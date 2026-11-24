import { describe, expect, it } from "vitest";
import {
  QUALITY_CONFIG as C,
  TIERS,
  TIER_ORDER,
  createSampler,
  initialTier,
  type QualityEnv,
} from "@world/quality";

const strong: QualityEnv = { cores: 8, viewportWidth: 1440, deviceMemory: 8, coarsePointer: false };

describe("initialTier", () => {
  it("starts at medium on a capable device, never at high", () => {
    expect(initialTier(strong)).toBe("medium");
    expect(initialTier({ ...strong, cores: 64, deviceMemory: 64 })).toBe("medium");
  });
  it("starts at low with fewer cores than the threshold", () => {
    expect(initialTier({ ...strong, cores: C.minCores - 1 })).toBe("low");
    expect(initialTier({ ...strong, cores: C.minCores })).toBe("medium");
  });
  it("starts at low on a small, low-memory viewport", () => {
    expect(initialTier({ ...strong, viewportWidth: C.smallViewportPx - 1, deviceMemory: 2 })).toBe("low");
  });
  it("starts at low on a coarse pointer with low memory", () => {
    expect(initialTier({ ...strong, coarsePointer: true, deviceMemory: 2 })).toBe("low");
  });
  it("does not hold an unknown deviceMemory (Safari, Firefox) against the device", () => {
    expect(
      initialTier({ cores: 8, viewportWidth: 390, deviceMemory: undefined, coarsePointer: true })
    ).toBe("medium");
  });
});

describe("tiers", () => {
  it("get strictly richer from low to high", () => {
    const [low, medium, high] = TIER_ORDER.map((n) => TIERS[n]);
    expect(low.stars).toBeLessThan(medium.stars);
    expect(medium.stars).toBeLessThan(high.stars);
    expect(low.dpr).toBeLessThanOrEqual(medium.dpr);
    expect(medium.dpr).toBeLessThanOrEqual(high.dpr);
    expect([low.bloom, medium.bloom, high.bloom]).toEqual([false, false, true]);
  });
});

/** Feeds `frames` frames of `dt` ms starting at `t`; returns the first non-zero answer (and its time). */
function feed(sampler: ReturnType<typeof createSampler>, dt: number, frames: number, t: { now: number }) {
  for (let i = 0; i < frames; i++) {
    t.now += dt;
    const change = sampler.sample(dt, t.now);
    if (change !== 0) return { change, at: t.now };
  }
  return null;
}

/** The warm-up opens at the first sample: start there, then step just past it. */
function startWarm(s: ReturnType<typeof createSampler>): { now: number } {
  s.sample(16, 0);
  return { now: C.warmupMs + 1 };
}

describe("createSampler", () => {
  it("ignores everything during the warm-up", () => {
    const s = createSampler("medium");
    const t = { now: 0 };
    // 2 s of terrible frames, still inside the 2.5 s warm-up.
    expect(feed(s, 100, 20, t)).toBeNull();
    expect(s.tier).toBe("medium");
  });

  it("steps down when the window averages above 24 ms", () => {
    const s = createSampler("medium");
    const t = startWarm(s);
    const hit = feed(s, 30, C.windowFrames + 5, t);
    expect(hit?.change).toBe(-1);
    expect(s.tier).toBe("low");
    expect(s.downgraded).toBe(true);
  });

  it("does not step down on a window averaging just below the threshold", () => {
    const s = createSampler("medium");
    const t = startWarm(s);
    expect(feed(s, C.slowAvgMs - 1, C.windowFrames * 3, t)).toBeNull();
  });

  it("cannot go below low", () => {
    const s = createSampler("low");
    const t = startWarm(s);
    expect(feed(s, 40, C.windowFrames * 3, t)).toBeNull();
    expect(s.tier).toBe("low");
  });

  it("steps down one tier at a time, with a new warm-up in between", () => {
    const s = createSampler("high");
    const t = startWarm(s);
    expect(feed(s, 30, C.windowFrames + 5, t)?.change).toBe(-1);
    expect(s.tier).toBe("medium");
    // Right after a change the warm-up is open again: nothing happens.
    expect(feed(s, 30, 10, t)).toBeNull();
    t.now += C.warmupMs;
    expect(feed(s, 30, C.windowFrames + 5, t)?.change).toBe(-1);
    expect(s.tier).toBe("low");
  });

  it("steps up after a sustained fast stretch (> 5 s under 11 ms)", () => {
    const s = createSampler("medium");
    const t = startWarm(s);
    const hit = feed(s, 8, 1000, t);
    expect(hit?.change).toBe(1);
    expect(s.tier).toBe("high");
    // It must have waited: the window fill + 5 s of fast frames.
    expect(hit!.at - (C.warmupMs + 1)).toBeGreaterThan(C.fastSustainMs);
  });

  it("never steps up again once it has stepped down", () => {
    const s = createSampler("medium");
    const t = startWarm(s);
    expect(feed(s, 30, C.windowFrames + 5, t)?.change).toBe(-1);
    t.now += C.warmupMs;
    // A minute of perfect frames.
    expect(feed(s, 6, 10_000, t)).toBeNull();
    expect(s.tier).toBe("low");
    expect(s.downgraded).toBe(true);
  });

  it("does not step above high", () => {
    const s = createSampler("high");
    const t = startWarm(s);
    expect(feed(s, 6, 2000, t)).toBeNull();
    expect(s.tier).toBe("high");
  });

  it("ignores an isolated hiccup (tab switch, GC) instead of downgrading", () => {
    const s = createSampler("medium");
    const t = startWarm(s);
    feed(s, 8, C.windowFrames - 1, t);
    t.now += 3000;
    expect(s.sample(3000, t.now)).toBe(0);
    expect(feed(s, 8, 60, t)?.change ?? 0).not.toBe(-1);
    expect(s.tier).not.toBe("low");
  });

  it("counts sustained overload (≥ 15 consecutive long frames) as real", () => {
    const s = createSampler("medium");
    const t = startWarm(s);
    // 300 ms frames are above `ignoreOverMs`, but a device stuck there must still step down.
    const hit = feed(s, 300, C.sustainedOverFrames + C.windowFrames + 5, t);
    expect(hit?.change).toBe(-1);
  });
});
