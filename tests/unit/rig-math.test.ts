import { describe, expect, it } from "vitest";
import {
  DWELL,
  TRAVEL,
  blendFromF,
  clamp01,
  computeAnchors,
  curveParam,
  filmOffsetAt,
  locate,
  nearestStation,
  smootherstep,
} from "@world/rig-math";

describe("blendFromF", () => {
  it("dwells before .18 and has arrived by .82", () => {
    expect(DWELL + TRAVEL).toBeCloseTo(0.82, 10);
    expect(blendFromF(0)).toBe(0);
    expect(blendFromF(0.18)).toBe(0);
    expect(blendFromF(0.82)).toBeCloseTo(1, 10);
    expect(blendFromF(1)).toBe(1);
  });
  it("is exactly half way in the middle and monotonic", () => {
    expect(blendFromF(0.5)).toBeCloseTo(0.5, 10);
    let prev = -1;
    for (let f = 0; f <= 1.0001; f += 0.01) {
      const b = blendFromF(f);
      expect(b).toBeGreaterThanOrEqual(prev);
      prev = b;
    }
  });
  it("clamps out-of-range input", () => {
    expect(blendFromF(-5)).toBe(0);
    expect(blendFromF(5)).toBe(1);
    expect(clamp01(NaN)).toBeNaN(); // documents the contract: callers pass finite numbers
  });
});

describe("smootherstep", () => {
  it("has flat ends", () => {
    expect(smootherstep(0)).toBe(0);
    expect(smootherstep(1)).toBe(1);
    expect(smootherstep(0.001)).toBeLessThan(1e-6);
  });
});

describe("computeAnchors", () => {
  const vh = 800;
  it("centres each station in the viewport", () => {
    // A 400 px station at top 1000 is centred when scrollY = 1000 + 200 − 400.
    expect(computeAnchors([{ top: 1000, height: 400 }], vh)).toEqual([800]);
  });
  it("caps very tall stations at 1.2 viewports", () => {
    const [a] = computeAnchors([{ top: 0, height: 5000 }], vh);
    expect(a).toBe((1.2 * vh) / 2 - vh / 2);
  });
  it("is strictly increasing even when stations overlap", () => {
    const anchors = computeAnchors(
      [
        { top: 0, height: 800 },
        { top: 0, height: 800 },
        { top: 0, height: 800 },
      ],
      vh
    );
    for (let i = 1; i < anchors.length; i++) expect(anchors[i]).toBeGreaterThan(anchors[i - 1]);
  });
});

describe("locate", () => {
  const anchors = [0, 1000, 2000, 4000];
  it("stays on the first station before the first anchor", () => {
    expect(locate(anchors, -50)).toEqual({ index: 0, f: 0 });
    expect(locate([100, 1000], 20)).toEqual({ index: 0, f: 0 });
  });
  it("stays on the last station at and after the last anchor", () => {
    expect(locate(anchors, 4000)).toEqual({ index: 3, f: 0 });
    expect(locate(anchors, 9999)).toEqual({ index: 3, f: 0 });
  });
  it("interpolates inside a stretch", () => {
    expect(locate(anchors, 500)).toEqual({ index: 0, f: 0.5 });
    expect(locate(anchors, 1000)).toEqual({ index: 1, f: 0 });
    expect(locate(anchors, 3000)).toEqual({ index: 2, f: 0.5 });
  });
  it("handles fewer than two anchors", () => {
    expect(locate([], 10)).toEqual({ index: 0, f: 0 });
    expect(locate([500], 900)).toEqual({ index: 0, f: 0 });
  });
});

describe("curveParam / nearestStation", () => {
  it("maps (index, blend) onto [0, 1] along the stations", () => {
    expect(curveParam(0, 0, 5)).toBe(0);
    expect(curveParam(2, 0.5, 5)).toBeCloseTo(0.625, 10);
    expect(curveParam(4, 0, 5)).toBe(1);
    expect(curveParam(9, 1, 5)).toBe(1);
    expect(curveParam(0, 0.5, 1)).toBe(0);
  });
  it("picks the nearest station by the half-way rule", () => {
    expect(nearestStation(1, 0.49, 6)).toBe(1);
    expect(nearestStation(1, 0.5, 6)).toBe(2);
    expect(nearestStation(5, 0.9, 6)).toBe(5);
    expect(nearestStation(0, 0, 0)).toBe(0);
  });
});

describe("filmOffsetAt", () => {
  const stations = [
    { offset: -6, offsetNarrow: 0 },
    { offset: 4, offsetNarrow: 1 },
  ];
  it("uses the desktop offsets from 900 px up and the narrow ones below", () => {
    expect(filmOffsetAt(0, 0, stations, 1440)).toBe(-6);
    expect(filmOffsetAt(0, 1, stations, 1440)).toBe(4);
    expect(filmOffsetAt(0, 0.5, stations, 900)).toBe(-1);
    expect(filmOffsetAt(0, 0, stations, 899)).toBe(0);
    expect(filmOffsetAt(0, 1, stations, 390)).toBe(1);
  });
  it("copes with no stations and with an index past the end", () => {
    expect(filmOffsetAt(0, 0, [], 1440)).toBe(0);
    expect(filmOffsetAt(7, 0.5, stations, 1440)).toBe(4);
  });
});
