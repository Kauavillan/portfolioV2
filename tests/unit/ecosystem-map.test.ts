import { describe, expect, it } from "vitest";
import { getFeaturedProjects, getWorldData } from "@data/index";
import { createCoreRegion } from "@world/scenes/core";
import { createWorkRegion } from "@world/scenes/work";
import type { WorkRegion } from "@world/types";

// InIn's artifact (`ecosystem-map`): a network of nodes over a map of contour lines.
// Built through the work region, as the engine builds it (`three` stays under src/world).

const projects = getWorldData().projects.map((p) => ({
  id: p.id,
  artifact: p.artifact,
  mood: p.mood,
  ...(p.variants ? { variants: p.variants.map((v) => ({ id: v.id, mood: v.mood })) } : {}),
}));

type WorkOptions = Parameters<typeof createWorkRegion>[0];

/** The loose shape of the objects the test looks at. */
interface Node {
  name: string;
  visible: boolean;
  userData: Record<string, unknown>;
  geometry?: { attributes: Record<string, { array: ArrayLike<number>; count: number }> };
  traverse(fn: (o: Node) => void): void;
}

function makeWork(reduced: boolean) {
  const camera = { position: createCoreRegion({ reduced: true }).emitter.clone() };
  const region: WorkRegion = createWorkRegion({
    reduced,
    camera: camera as unknown as WorkOptions["camera"],
    projects,
    maxAnisotropy: 1,
    cull: () => true,
    invalidate: () => {},
  });
  const holder = region.pickables.find((h) => h.userData.projectId === "inin") as unknown as Node;
  return { region, holder };
}

/** Everything the renderer would draw: a visible object that owns geometry (instanced meshes count once). */
const drawCalls = (holder: Node) => {
  const calls: Node[] = [];
  holder.traverse((o) => {
    if (o.geometry && o.visible) calls.push(o);
  });
  return calls;
};

describe("InIn's ecosystem-map artifact", () => {
  it("is the first featured project, ahead of Magipass", () => {
    const ids = getFeaturedProjects().map((p) => p.id);
    expect(ids[0]).toBe("inin");
    expect(ids).toEqual(["inin", "magipass", "qrypt", "entropyle", "deepquiz"]);
    expect(getWorldData().projects[0].artifact).toBe("ecosystem-map");
  });

  it("stays within nine draw calls, with an invisible hit proxy to click on", () => {
    const { holder } = makeWork(true);
    expect(drawCalls(holder).length).toBeLessThanOrEqual(9);
    let proxies = 0;
    holder.traverse((o) => {
      if (o.name === "hit-proxy") {
        proxies++;
        expect(o.visible).toBe(false);
      }
    });
    expect(proxies).toBe(1);
  });

  it("tells the picker every solid belongs to the project", () => {
    const { holder } = makeWork(true);
    holder.traverse((o) => expect(o.userData.projectId).toBe("inin"));
  });

  it("draws contour lines that are whole segments and fade out towards the rim", () => {
    const { holder } = makeWork(true);
    const lines = drawCalls(holder).filter((o) => o.geometry?.attributes.color);
    expect(lines).toHaveLength(1);
    const { position, color } = lines[0].geometry!.attributes;
    expect(position.count % 2, "segments come in pairs of vertices").toBe(0);
    expect(position.count).toBeGreaterThan(1000);
    expect(color.count).toBe(position.count);
    // The farthest vertices are black (invisible when added to the sky).
    let brightestAtRim = 0;
    for (let i = 0; i < position.count; i++) {
      const x = position.array[i * 3];
      const y = position.array[i * 3 + 1];
      if (Math.hypot(x, y) > 12) {
        brightestAtRim = Math.max(brightestAtRim, color.array[i * 3], color.array[i * 3 + 1], color.array[i * 3 + 2]);
      }
    }
    expect(brightestAtRim).toBeLessThan(0.02);
  });

  it("builds the same map on every load", () => {
    const geometryOf = (holder: Node) =>
      drawCalls(holder).find((o) => o.geometry?.attributes.color)!.geometry!.attributes.position;
    const a = geometryOf(makeWork(true).holder);
    const b = geometryOf(makeWork(true).holder);
    expect(a.count).toBe(b.count);
    expect(Array.from(a.array).slice(0, 300)).toEqual(Array.from(b.array).slice(0, 300));
  });

  it.each([true, false])("keeps every spark on screen while it runs (reduced motion: %s)", (reduced) => {
    const { region, holder } = makeWork(reduced);
    const sparks = drawCalls(holder).find((o) => o.geometry?.attributes.position.count === 8 && !o.geometry.attributes.color)!;
    expect(sparks, "a Points object with one vertex per spark").toBeDefined();
    for (let frame = 0; frame < 240; frame++) {
      region.update(frame / 60, frame > 60, 1 / 60, frame > 60 ? "project:inin" : null);
    }
    const { array } = sparks.geometry!.attributes.position;
    for (const value of Array.from(array)) expect(Number.isFinite(value)).toBe(true);
    // No spark strays beyond the network.
    for (let i = 0; i < array.length; i += 3) expect(Math.hypot(array[i], array[i + 1], array[i + 2])).toBeLessThan(15);
  });

  it("disposes without leaving anything behind to throw on", () => {
    const { region } = makeWork(true);
    expect(() => region.dispose()).not.toThrow();
  });
});
