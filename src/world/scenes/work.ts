import {
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  Group,
  Line,
  LineDashedMaterial,
  Vector3,
  type Camera,
  type Material,
  type Object3D,
  type Texture,
} from "three";
import type { WorldProject } from "@data/types";
import { SECTOR_MOODS } from "@data/world";
import { projectStation } from "@lib/contract";
import { ARTIFACTS, type Artifact } from "./artifacts";
import type { Station, WorkRegion } from "../types";
import { disposeObject } from "../util/dispose";
import { FADE_FLOOR, distanceFade, perFrameRate } from "../util/ease";
import { WORLD_SEED } from "../util/rng";
import { loadProjectTexture } from "../util/texture";

/** Hover scale is `1 + HOVER_SCALE · h`, `h` eased by `HOVER_EASE` per frame at 60 fps. */
const HOVER_SCALE = 0.05;
const HOVER_EASE = 0.12;
/** Camera displacement from an artifact's centre: the same head-on shot for every project. */
const CAMERA_OFFSET = new Vector3(-6, 3, 52);
/**
 * The corridor is one scene, like every other section's: while the camera is in it
 * (within `FADE_NEAR` of the NEAREST artifact) every artifact stands at its own place
 * at full size, not just the one in focus and the next. Only when the camera leaves
 * does the whole corridor dissolve (gone beyond `FADE_FAR`), so it never clutters the
 * scenes before and after it. The entry station is 81 units from the first artifact,
 * every project station 52 from its own.
 */
export const FADE_NEAR = 100;
export const FADE_FAR = 160;
/** Opacity of the dashed line at full presence. */
const LINE_OPACITY = 0.35;

/**
 * Where project `i` floats: a line receding along −Z that wanders sideways and
 * up/down, so the camera flies a gentle slalom instead of a straight tunnel.
 */
export function projectCenter(i: number, out = new Vector3()): Vector3 {
  return out.set(48 + Math.sin(1.7 * i) * 14, -6 + Math.cos(1.3 * i) * 6, -300 - 80 * i);
}

/**
 * Opts everything under `root` out of the scene fog. Called while the region is built,
 * before the first compile, so no shader is ever rebuilt for it.
 */
function unfog(root: Object3D): void {
  root.traverse((object) => {
    const { material } = object as { material?: Material | Material[] };
    if (!material) return;
    for (const m of Array.isArray(material) ? material : [material]) {
      if ("fog" in m) m.fog = false; // basic, standard, points, line and shader materials have it
    }
  });
}

interface WorkOptions {
  reduced: boolean;
  camera: Camera;
  projects: readonly WorldProject[];
  /** Max anisotropy the GPU offers (textures use a moderate share). */
  maxAnisotropy: number;
  /** Aborting stops texture loads that are still in flight. */
  signal?: AbortSignal;
  /** True once faded-out artifacts may be hidden (after the engine has compiled every shader). */
  cull: () => boolean;
  /** Something changed outside the frame loop (a texture arrived): reduced motion needs a redraw. */
  invalidate: () => void;
}

interface Entry {
  id: string;
  /** `project:<id>`: the `data-station` value of this project's article. */
  stationKey: string;
  artifact: Artifact;
  holder: Group;
  /** Hover amount, 0..1. */
  h: number;
  /** The project's apps in switch order: its own id first, then its variants'. */
  appIds: readonly string[];
  /** The sky mood of each app, in the same order. */
  moods: readonly (readonly [string, string])[];
}

/**
 * Work: one procedural artifact per featured project, strung along a dashed
 * line, with one camera station each (`project:<id>`) plus an entry station
 * (`work`) that looks down the corridor. Driven entirely by `projects`.
 */
export function createWorkRegion(options: WorkOptions): WorkRegion {
  const { reduced, projects } = options;
  const group = new Group();
  const entries: Entry[] = [];
  const stations: Record<string, Station> = {};
  const centers = projects.map((_, i) => projectCenter(i));
  let hoverId: string | null = null;
  let disposed = false;

  projects.forEach((project, i) => {
    const def = ARTIFACTS[project.artifact];
    const [a, b] = project.mood;
    const variants = project.variants ?? [];
    const artifact = def.create({
      colors: { a: new Color(a), b: new Color(b) },
      reduced,
      seed: WORLD_SEED + i * 101,
      variants: variants.map((v) => ({ a: new Color(v.mood[0]), b: new Color(v.mood[1]) })),
    });
    const holder = new Group();
    holder.position.copy(centers[i]);
    holder.add(artifact.group);
    // Every object the picker can hit knows which project it belongs to.
    holder.traverse((object) => {
      object.userData.projectId = project.id;
    });
    // Far artifacts must read as objects, not as the dark silhouettes the scene fog
    // (tuned for what is within a few hundred units) makes of them.
    unfog(holder);
    group.add(holder);
    const stationKey = projectStation(project.id);
    entries.push({
      id: project.id,
      stationKey,
      artifact,
      holder,
      h: 0,
      appIds: [project.id, ...variants.map((v) => v.id)],
      moods: [project.mood, ...variants.map((v) => v.mood)],
    });

    stations[stationKey] = {
      position: centers[i].clone().add(CAMERA_OFFSET),
      target: centers[i].clone(),
      offset: -6,
      offsetNarrow: 0,
      mood: project.mood,
    };

    // The images arrive after the world is already up: they never block the boot.
    // Slot 0 is the project's own image, 1.. its variants' (each app has its own icon).
    if (def.wantsTexture) {
      const images = [project.image, ...variants.map((v) => v.image)];
      images.forEach((image, slot) => {
        if (!image) return;
        void loadProjectTexture(image, Math.min(4, options.maxAnisotropy), options.signal).then(
          (texture: Texture | null) => {
            if (!texture) return;
            if (disposed) {
              texture.dispose();
              return;
            }
            artifact.setTexture?.(texture, slot);
            options.invalidate();
          },
        );
      });
    }
  });

  // ── The dashed line through every centre ───────────────────────────────
  let line: Line<BufferGeometry, LineDashedMaterial> | null = null;
  if (centers.length >= 2) {
    // A lead-in point behind the first artifact makes the line visible from the entry station.
    const lead = centers[0].clone().add(new Vector3(-4, 2, 90));
    const curve = new CatmullRomCurve3([lead, ...centers], false, "centripetal");
    line = new Line(
      new BufferGeometry().setFromPoints(curve.getPoints(40 * centers.length)),
      new LineDashedMaterial({
        color: new Color("#ffb35c"),
        dashSize: 1.2,
        gapSize: 2.4,
        transparent: true,
        opacity: LINE_OPACITY,
      }),
    );
    line.computeLineDistances();
    unfog(line);
    group.add(line);
  }

  // The entry station: the corridor, with the first artifact far ahead.
  const first = centers[0] ?? new Vector3(48, -6, -300);
  stations.work = {
    position: first.clone().add(new Vector3(-10, 6, 80)),
    target: first.clone().add(new Vector3(0, -1, -20)),
    offset: -6,
    offsetNarrow: 0,
    mood: SECTOR_MOODS.work,
  };

  const middle = centers[Math.floor(centers.length / 2)] ?? first;
  const pickables = entries.map((e) => e.holder);

  return {
    group,
    stations,
    emitter: middle.clone(),
    projectEmitters: entries.map((e, i) => ({ id: e.id, position: centers[i].clone() })),
    pickables,

    setHover(id) {
      hoverId = id;
    },

    setVariant(projectId, variantId) {
      const entry = entries.find((e) => e.id === projectId);
      const index = entry?.appIds.indexOf(variantId) ?? -1;
      if (!entry || index < 0) return;
      entry.artifact.setVariant?.(index);
      // The engine reads the active station's mood every frame and eases towards it, so
      // handing the station the selected app's mood is all it takes to tint the sky.
      stations[entry.stationKey].mood = entry.moods[index];
      options.invalidate();
    },

    appId(projectId, index) {
      return entries.find((e) => e.id === projectId)?.appIds[index] ?? null;
    },

    update(t, _active, dt, stationKey) {
      const k = reduced ? 1 : perFrameRate(HOVER_EASE, dt);
      // One factor for the whole corridor, from the NEAREST artifact: they all show
      // together (each scaled about its own centre) or none does.
      let nearest = Infinity;
      for (const entry of entries) {
        nearest = Math.min(nearest, options.camera.position.distanceTo(entry.holder.position));
      }
      const fade = distanceFade(nearest, FADE_NEAR, FADE_FAR);
      const shown = !options.cull() || fade > FADE_FLOOR;
      for (const entry of entries) {
        entry.h += ((entry.id === hoverId ? 1 : 0) - entry.h) * k;
        entry.holder.scale.setScalar(fade * (1 + HOVER_SCALE * entry.h));
        entry.holder.visible = shown;
        // The artifact animates fully only while ITS station is the one in focus.
        entry.artifact.update(t, entry.stationKey === stationKey, dt);
      }
      if (line) {
        line.material.opacity = LINE_OPACITY * fade;
        line.visible = shown;
      }
    },

    dispose() {
      disposed = true;
      for (const entry of entries) entry.artifact.dispose();
      disposeObject(group);
      group.clear();
    },
  };
}
