import { describe, expect, it } from "vitest";
import { getWorldData } from "@data/index";
import { createApertureRegion } from "@world/scenes/aperture";
import { createCoreRegion } from "@world/scenes/core";
import { createWorkRegion, FADE_FAR, FADE_NEAR } from "@world/scenes/work";
import type { Region, WorkRegion } from "@world/types";

// The work corridor is one scene: from any of its stations EVERY project object
// stands at its own place at full size; from the scenes around it, none does.

// No `image`: the texture loader has no business running in node.
const projects = getWorldData().projects.map((p) => ({ id: p.id, artifact: p.artifact, mood: p.mood }));

type WorkOptions = Parameters<typeof createWorkRegion>[0];

function makeWork() {
  // `three` may only be imported under src/world (the rule protects the bundles), so the
  // camera's position is a Vector3 borrowed from a region; all the region reads is `.position`.
  const camera = { position: createCoreRegion({ reduced: true }).emitter.clone() };
  const region: WorkRegion = createWorkRegion({
    reduced: true,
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
