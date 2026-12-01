import { describe, expect, it } from "vitest";
import { getWorldData } from "@data/index";
import { createApertureRegion } from "@world/scenes/aperture";
import { createCoreRegion } from "@world/scenes/core";
import { createWorkRegion, FADE_FAR, FADE_NEAR } from "@world/scenes/work";
import type { Region, WorkRegion } from "@world/types";

// The work corridor is one scene: from any of its stations EVERY project object
// stands at its own place at full size; from the scenes around it, none does.

// No `image`: the texture loader has no business running in node.
const projects = getWorldData().projects.map((p) => ({
  id: p.id,
  artifact: p.artifact,
  mood: p.mood,
  ...(p.variants ? { variants: p.variants.map((v) => ({ id: v.id, mood: v.mood })) } : {}),
}));

type WorkOptions = Parameters<typeof createWorkRegion>[0];

function makeWork(reduced = true) {
  // `three` may only be imported under src/world (the rule protects the bundles), so the
  // camera's position is a Vector3 borrowed from a region; all the region reads is `.position`.
  const camera = { position: createCoreRegion({ reduced: true }).emitter.clone() };
  const region: WorkRegion = createWorkRegion({
    reduced,
    camera: camera as unknown as WorkOptions["camera"],
    projects,
    maxAnisotropy: 1,
    cull: () => true,
    invalidate: () => {},
  });
  /** Puts the camera at a station and runs one frame. */
  const visit = (station: { position: { x: number; y: number; z: number } }) => {
    camera.position.set(station.position.x, station.position.y, station.position.z);
    region.update(0, true, 1 / 60, null);
  };
  return { region, camera, visit };
}

const holders = (region: WorkRegion) => region.pickables;

describe("work region", () => {
  it("has the five featured projects, so the checks below mean something", () => {
    expect(projects.length).toBeGreaterThanOrEqual(5);
  });

  it("shows every project object at full size from every station of the corridor", () => {
    const { region, visit } = makeWork();
    const keys = Object.keys(region.stations);
    expect(keys).toContain("work");
    expect(keys.filter((k) => k.startsWith("project:"))).toHaveLength(projects.length);

    for (const key of keys) {
      visit(region.stations[key]);
      for (const holder of holders(region)) {
        expect(holder.visible, `${key}: ${holder.userData.projectId} visible`).toBe(true);
        expect(holder.scale.x, `${key}: ${holder.userData.projectId} scale`).toBe(1);
      }
    }
  });

  it("keeps every object where the layout puts it", () => {
    const { region, visit } = makeWork();
    const before = holders(region).map((h) => h.position.clone());
    for (const station of Object.values(region.stations)) visit(station);
    holders(region).forEach((h, i) => expect(h.position.equals(before[i])).toBe(true));
  });

  it("hides the whole corridor, objects and line, from the scenes before it", () => {
    const { region, visit } = makeWork();
    for (const other of [createCoreRegion({ reduced: true }), createApertureRegion({ reduced: true })]) {
      for (const [key, station] of Object.entries(other.stations)) {
        visit(station);
        for (const holder of holders(region)) {
          expect(holder.visible, `${key}: ${holder.userData.projectId} hidden`).toBe(false);
        }
      }
      other.dispose();
    }
  });

  it("dissolves as a whole: all objects share one factor between FADE_FAR and FADE_NEAR", () => {
    expect(FADE_NEAR).toBeLessThan(FADE_FAR);
    const { region, camera } = makeWork();
    const first = holders(region)[0].position;
    // Walk the camera straight out from the first artifact through the fade band.
    for (let d = FADE_NEAR; d <= FADE_FAR; d += (FADE_FAR - FADE_NEAR) / 6) {
      camera.position.set(first.x, first.y, first.z + d);
      region.update(0, false, 1 / 60, null);
      const scales = holders(region).map((h) => h.scale.x);
      // Scaled about each own centre (positions untouched), so the only thing that can
      // differ between objects is the hover — and nothing is hovered.
      expect(new Set(scales).size).toBe(1);
    }
    camera.position.set(first.x, first.y, first.z + FADE_FAR);
    region.update(0, false, 1 / 60, null);
    expect(holders(region)[0].visible).toBe(false);
  });

  it("disposes cleanly", () => {
    const { region } = makeWork();
    const regions: Region[] = [region];
    expect(() => regions.forEach((r) => r.dispose())).not.toThrow();
  });
});

// Magipass groups a second app (Saideira): one object, two cards, a frame on the selected one.
describe("a project that groups several apps", () => {
  const grouped = projects.find((p) => p.variants?.length)!;
  const stationKey = `project:${grouped.id}`;
  const [first, second] = [grouped.id, grouped.variants![0].id];

  /** The loose shape of the objects the test looks at (`three` stays under src/world). */
  type Node = {
    type: string;
    visible: boolean;
    userData: Record<string, unknown>;
    position: { y: number };
    geometry?: { type: string };
    material?: { type: string };
    children: Node[];
    traverse(fn: (o: Node) => void): void;
  };
  const holderOf = (region: WorkRegion) =>
    holders(region).find((h) => h.userData.projectId === grouped.id) as unknown as Node;
  /** The selection frame: the only flat outline (a `ShapeGeometry` with a basic material) at the holder's top level. */
  const frameOf = (region: WorkRegion) =>
    holderOf(region).children[0].children.find(
      (o) => o.geometry?.type === "ShapeGeometry" && o.material?.type === "MeshBasicMaterial",
    )!;

  it("is only the data that says so: one project here, the rest keep a single card", () => {
    expect(grouped.id).toBe("magipass");
    expect(projects.filter((p) => p.variants?.length)).toHaveLength(1);
  });

  it("names the apps in switch order: the project first", () => {
    const { region } = makeWork();
    expect(region.appId(first, 0)).toBe(first);
    expect(region.appId(first, 1)).toBe(second);
    expect(region.appId(first, 2)).toBeNull();
    expect(region.appId("nope", 0)).toBeNull();
  });

  it("tells the picker which app a hit belongs to: each card's solids carry its index", () => {
    const { region } = makeWork();
    const indices = new Set<unknown>();
    holderOf(region).traverse((o) => {
      if (o.userData.projectId === grouped.id && "variantIndex" in o.userData) indices.add(o.userData.variantIndex);
    });
    expect([...indices].sort()).toEqual([0, 1]);
  });

  it("never lets the selection frame be a click target", () => {
    const { region } = makeWork();
    const frame = frameOf(region) as unknown as { raycast: (raycaster: unknown, hits: unknown[]) => void };
    const hits: unknown[] = [];
    frame.raycast({}, hits);
    expect(hits).toEqual([]);
  });

  it.each([true, false])("moves the frame to the other card when the app changes, and the station takes its mood (reduced: %s)", (reduced) => {
    const { region, visit } = makeWork(reduced);
    visit(region.stations[stationKey]);
    const before = frameOf(region).position.y;
    const moodBefore = region.stations[stationKey].mood;

    region.setVariant(first, second);
    for (let i = 0; i < 120; i++) region.update(i / 60, true, 1 / 60, stationKey);

    expect(frameOf(region).position.y).toBeLessThan(before - 5); // the second card is below
    expect(region.stations[stationKey].mood).toEqual(grouped.variants![0].mood);
    expect(region.stations[stationKey].mood).not.toEqual(moodBefore);

    region.setVariant(first, first);
    for (let i = 0; i < 180; i++) region.update(2 + i / 60, true, 1 / 60, stationKey);
    expect(frameOf(region).position.y).toBeCloseTo(before, 1);
    expect(region.stations[stationKey].mood).toEqual(grouped.mood);
  });

  it("does not teleport: right after the switch the frame is still on its way", () => {
    const { region, visit } = makeWork(false);
    visit(region.stations[stationKey]);
    const start = frameOf(region).position.y;
    region.setVariant(first, second);
    region.update(0.5, true, 1 / 60, stationKey);
    const y = frameOf(region).position.y;
    expect(y).toBeLessThan(start);
    expect(y).toBeGreaterThan(start - 1); // one frame later it has barely left a ~10 unit trip

    // ...and it keeps going, then lands on the second card.
    for (let i = 0; i < 240; i++) region.update(1 + i / 60, true, 1 / 60, stationKey);
    expect(frameOf(region).position.y).toBeLessThan(start - 8);
  });

  it("with reduced motion lands on the other card at once (there is no frame loop to animate it)", () => {
    const { region, visit } = makeWork(true);
    visit(region.stations[stationKey]);
    const start = frameOf(region).position.y;
    region.setVariant(first, second);
    region.update(0, true, 0, stationKey); // the redraw `invalidate` asks for: no time passes
    expect(frameOf(region).position.y).toBeLessThan(start - 8);
  });

  it("ignores ids that are not one of the project's apps", () => {
    const { region } = makeWork();
    const mood = region.stations[stationKey].mood;
    region.setVariant(first, "nope");
    region.setVariant("nope", second);
    region.setVariant("qrypt", second); // another project's, not this one's
    expect(region.stations[stationKey].mood).toBe(mood);
  });

  it("does nothing to a project that shows a single app", () => {
    const { region } = makeWork();
    const single = projects.find((p) => !p.variants)!;
    const station = `project:${single.id}`;
    const mood = region.stations[station].mood;
    region.setVariant(single.id, single.id);
    region.setVariant(single.id, grouped.variants![0].id);
    expect(region.stations[station].mood).toBe(mood);
  });
});

