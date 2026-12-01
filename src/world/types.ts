// Public contracts of the world engine (ARCHITECTURE §6.1).
// Type-only imports from `three`: this file adds nothing to any bundle.

import type { PerspectiveCamera, Object3D, Vector3 } from "three";
import type { SectorKey, WorldData } from "@data/types";
import type { QualityName, QualityTier } from "./quality";

export type { QualityName, QualityTier };

/** One stop of the camera. Positions are world coordinates. */
export interface Station {
  position: Vector3;
  target: Vector3;
  /** Lateral film offset on desktop (negative pushes the scene to the right of the text). */
  offset: number;
  /** …below 900px (0 = centered). */
  offsetNarrow: number;
  /** Two hex colors that tint the sky while this station is in focus. */
  mood: readonly [string, string];
}

export interface StationEvent {
  index: number;
  /** The `data-station` value, e.g. `home`. */
  key: string;
  station: Station;
}

/** A scene of the world ("region"): owns its objects and its camera stations. */
export interface Region {
  group: Object3D;
  /** Key = `data-station` value. */
  stations: Record<string, Station>;
  /** Where its sound comes from (T28). */
  emitter: Vector3;
  /**
   * Seen from far away, fogged objects turn into dark silhouettes that clutter
   * the scene in front of them. With this, the engine scales the whole region
   * from 1 (camera within `near` of its emitter) down to nothing (beyond `far`).
   * Once it is nothing the region is also hidden, so it costs no draw calls —
   * unless `cull` is `false`: a region that owns a light must stay visible, because
   * adding or removing a light changes every lit material's shader program.
   */
  fade?: { near: number; far: number; cull?: boolean };
  /**
   * `active` = one of this region's stations is the one in focus; `stationKey`
   * is that station's `data-station` value (or the one in focus, from any region).
   */
  update(t: number, active: boolean, dt: number, stationKey: string | null): void;
  setQuality?(tier: QualityTier): void;
  /** Drawing-buffer size in px: for anything sized in screen pixels (point sprites). */
  setViewport?(width: number, height: number, pixelRatio: number): void;
  dispose(): void;
}

/** The work region: one object per project, which the picker (T25) can hit. */
export interface WorkRegion extends Region {
  /** Groups whose meshes carry `userData.projectId`. */
  pickables: Object3D[];
  /** The project under the pointer (or `null`): the object scales up. */
  setHover(id: string | null): void;
  /**
   * Selects an app of a project that groups more than one (`variantId` is a variant's
   * id, or the project's own id for the first): its object highlights that app and the
   * station's sky takes its mood. Unknown ids are ignored.
   */
  setVariant(projectId: string, variantId: string): void;
  /** The id of the app at `index` of a project (0 = the project itself), or `null` if there is none. */
  appId(projectId: string, index: number): string | null;
  /** One sound source per project (T28). */
  projectEmitters: { id: string; position: Vector3 }[];
}

/** The skills region: stars that the DOM chips can light up. */
export interface SkillsRegion extends Region {
  /** `group:skill` lights one star, `group` the whole group; unknown keys are ignored. */
  light(key: string, on: boolean): void;
}

export interface WorldOptions extends WorldData {
  /** The `[data-world]` element; the canvas is created inside it. */
  container: HTMLElement;
  reduced: boolean;
  /** Aborting stops the boot between stages (React StrictMode / unmount during the await). */
  signal?: AbortSignal;
  /** An object was clicked/tapped: the id of the app it shows (a project's own id, or a variant's). */
  onPick: (appId: string) => void;
  onHover: (projectId: string) => void;
  /** Called every frame with the camera (audio listener, T28). */
  onFrame: (camera: PerspectiveCamera) => void;
  onStation: (event: StationEvent) => void;
  /** Debug/telemetry: the quality tier changed. */
  onQuality?: (tier: QualityName) => void;
}

export interface WorldHandle {
  rig: {
    /** 0 → 1 fly-in blend (T27). Starts at 1 (no intro). */
    intro: { value: number };
    focus: { index: number; blend: number };
  };
  readonly quality: QualityName;
  emitters: { key: SectorKey; position: Vector3 }[];
  /** Sound sources of the project objects, by project id. */
  projectEmitters: { id: string; position: Vector3 }[];
  /** Lights a skill star (`group:skill` or `group`) — T22. */
  lightSkill: (key: string, on: boolean) => void;
  /** Selects an app of a project that groups several (see `WorkRegion.setVariant`). */
  setVariant: (projectId: string, variantId: string) => void;
  /** Re-reads the DOM stations after a layout refresh. */
  refresh: () => void;
  dispose: () => void;
}
