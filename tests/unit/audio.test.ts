import { describe, expect, it } from "vitest";
import {
  FADE_IN_S,
  HOVER_THROTTLE_MS,
  MASTER_HEADROOM,
  createThrottle,
  masterTarget,
} from "@audio/pure";
import {
  ARRIVE_SCALE,
  SECTOR_DYADS,
  arriveChord,
  arriveRoot,
  fillImpulse,
  fillNoise,
  listenerPose,
  midiToHz,
  mulberry32,
  poseChanged,
} from "@audio/material";
import { DEFAULT_PREFS, mergePrefs, parsePrefs } from "@audio/prefs";
import { SECTOR_ORDER } from "@data/world";

describe("note table", () => {
  it("is equal-tempered around A4 = 440 Hz", () => {
    expect(midiToHz(69)).toBe(440);
    expect(midiToHz(81)).toBeCloseTo(880, 8);
    expect(midiToHz(57)).toBeCloseTo(220, 8);
    expect(midiToHz(60)).toBeCloseTo(261.6256, 3);
  });
  it("climbs the scale as you scroll down, clamped at both ends", () => {
    for (let i = 1; i < ARRIVE_SCALE.length; i++) expect(ARRIVE_SCALE[i]).toBeGreaterThan(ARRIVE_SCALE[i - 1]);
    expect(arriveRoot(-3)).toBe(ARRIVE_SCALE[0]);
    expect(arriveRoot(0)).toBe(ARRIVE_SCALE[0]);
    expect(arriveRoot(999)).toBe(ARRIVE_SCALE.at(-1));
    expect(arriveRoot(NaN)).toBe(ARRIVE_SCALE[0]);
    expect(arriveRoot(2.9)).toBe(ARRIVE_SCALE[2]);
  });
  it("builds the arrival chord over its root", () => {
    const [root, fifth, top] = arriveChord(0);
    expect(root).toBe(ARRIVE_SCALE[0]);
    expect(fifth / root).toBeCloseTo(1.5, 10);
    expect(top / root).toBeCloseTo(2.01, 10);
  });
  it("gives every sector a dyad that climbs from home to contact", () => {
    const lows = SECTOR_ORDER.map((k) => SECTOR_DYADS[k][0]);
    expect(lows).toHaveLength(6);
    // Non-decreasing: the ladder only goes up (contact is home an octave up).
    for (let i = 1; i < lows.length; i++) expect(lows[i]).toBeGreaterThanOrEqual(lows[i - 1]);
  });
});

describe("hover throttle", () => {
  it("lets the first through, then at most one per interval", () => {
    const t = createThrottle(HOVER_THROTTLE_MS);
    expect(t.allow(0)).toBe(true);
    expect(t.allow(HOVER_THROTTLE_MS - 1)).toBe(false);
    expect(t.allow(HOVER_THROTTLE_MS)).toBe(true);
    expect(t.allow(HOVER_THROTTLE_MS + 10)).toBe(false);
  });
  it("can be reset", () => {
    const t = createThrottle(100);
    t.allow(1000);
    expect(t.allow(1001)).toBe(false);
    t.reset();
    expect(t.allow(1002)).toBe(true);
  });
});

describe("levels", () => {
  it("maps volume linearly with headroom and clamps it", () => {
    expect(masterTarget(0)).toBe(0);
    expect(masterTarget(1)).toBe(MASTER_HEADROOM);
    expect(masterTarget(0.5)).toBeCloseTo(MASTER_HEADROOM / 2, 10);
    expect(masterTarget(-1)).toBe(0);
    expect(masterTarget(7)).toBe(MASTER_HEADROOM);
    expect(FADE_IN_S).toBeGreaterThan(1);
  });
});

describe("generated buffers", () => {
  it("are deterministic for a seed and differ between seeds", () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
    expect(mulberry32(1)()).not.toBe(mulberry32(2)());
  });
  it("fill the impulse response with a decaying tail and noise in [-1, 1)", () => {
    const ir = fillImpulse(new Float32Array(4800), 7);
    const rms = (from: number, to: number) =>
      Math.sqrt(ir.slice(from, to).reduce((s, v) => s + v * v, 0) / (to - from));
    expect(rms(0, 400)).toBeGreaterThan(rms(4400, 4800) * 5);
    expect(Math.abs(ir.at(-1)!)).toBeLessThan(1e-6);
    const noise = fillNoise(new Float32Array(1000), 3);
    expect(Math.min(...noise)).toBeGreaterThanOrEqual(-1);
    expect(Math.max(...noise)).toBeLessThan(1);
  });
});

describe("listener pose", () => {
  const identity = { x: 0, y: 0, z: 0, w: 1 };
  it("looks down −Z with +Y up for the identity rotation", () => {
    const pose = listenerPose({ position: { x: 1, y: 2, z: 3 }, quaternion: identity });
    expect(pose.position).toEqual({ x: 1, y: 2, z: 3 });
    expect(pose.forward).toEqual({ x: 0, y: 0, z: -1 });
    expect(pose.up).toEqual({ x: 0, y: 1, z: 0 });
  });
  it("turns with the camera (90° around Y: forward becomes −X)", () => {
    const s = Math.SQRT1_2;
    const pose = listenerPose({ position: { x: 0, y: 0, z: 0 }, quaternion: { x: 0, y: s, z: 0, w: s } });
    expect(pose.forward.x).toBeCloseTo(-1, 10);
    expect(pose.forward.z).toBeCloseTo(0, 10);
    expect(pose.up.y).toBeCloseTo(1, 10);
  });
  it("detects a change only beyond epsilon", () => {
    const a = listenerPose({ position: { x: 0, y: 0, z: 0 }, quaternion: identity });
    expect(poseChanged(null, a)).toBe(true);
    expect(poseChanged(a, { ...a, position: { x: 1e-4, y: 0, z: 0 } })).toBe(false);
    expect(poseChanged(a, { ...a, position: { x: 0.01, y: 0, z: 0 } })).toBe(true);
  });
});

describe("sound preferences", () => {
  it("are off by default (nothing plays until asked)", () => {
    expect(DEFAULT_PREFS.enabled).toBe(false);
  });
  it("merge untrusted data over the defaults", () => {
    expect(mergePrefs({ enabled: true, volume: 0.25, ambient: false, evil: "x" })).toEqual({
      enabled: true,
      volume: 0.25,
      ambient: false,
      interaction: true,
    });
  });
  it("fall back per field on wrong types and clamp the volume", () => {
    expect(mergePrefs({ enabled: "yes", volume: "loud", ambient: 1 })).toEqual(DEFAULT_PREFS);
    expect(mergePrefs({ volume: 9 }).volume).toBe(1);
    expect(mergePrefs({ volume: -9 }).volume).toBe(0);
    expect(mergePrefs({ volume: NaN }).volume).toBe(DEFAULT_PREFS.volume);
    expect(mergePrefs(null)).toEqual(DEFAULT_PREFS);
    expect(mergePrefs([1, 2])).toEqual(DEFAULT_PREFS);
  });
  it("round-trip through JSON and survive garbage", () => {
    const prefs = { enabled: true, volume: 0.8, ambient: false, interaction: true };
    expect(parsePrefs(JSON.stringify(prefs))).toEqual(prefs);
    expect(parsePrefs(null)).toEqual(DEFAULT_PREFS);
    expect(parsePrefs("{not json")).toEqual(DEFAULT_PREFS);
  });
});
