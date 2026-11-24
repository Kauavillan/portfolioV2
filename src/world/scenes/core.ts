import {
  AdditiveBlending,
  BoxGeometry,
  Color,
  Group,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PointLight,
  ShaderMaterial,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  TorusGeometry,
  Vector3,
} from "three";
import { SECTOR_MOODS } from "@data/world";
import type { QualityTier } from "../quality";
import { PLASMA_FRAGMENT, PLASMA_VERTEX } from "../shaders/plasma";
import type { Region } from "../types";
import { disposeObject } from "../util/dispose";
import { createRadialGradientTexture } from "../util/texture";

const STAR_RADIUS = 4.4;
const HALO_SCALE = 36;
const TICK_COUNT = 96;

type Axis = 0 | 1 | 2;

interface RingSpec {
  radius: number;
  tube: number;
  metal: "silver" | "copper";
  /** Resting orientation, Euler XYZ (rad). */
  tilt: readonly [number, number, number];
  /**
   * Angular velocity (rad/s) on each axis. The torus lies in its local XY plane,
   * so a drift on Y or X turns the whole ring over: the ellipse we see opens and
   * closes as it goes. Z only spins it in its own plane, which on a smooth ring
   * you would not see at all — it is there to carry the ticks round.
   */
  drift: readonly [number, number, number];
  /** An oscillation on top of the drift, so the ring rocks instead of only turning. */
  sway?: { axis: Axis; amplitude: number; rate: number };
}

/**
 * Three thin rings on very different planes, each turning about a different
 * axis at a different speed. Seen from the front they cross over the star and
 * over each other and never settle into the same picture twice.
 */
const RINGS: readonly RingSpec[] = [
  { radius: 8.1, tube: 0.1, metal: "silver", tilt: [0.5, 0, 0.12], drift: [0, 0.12, 0] },
  { radius: 10.5, tube: 0.1, metal: "copper", tilt: [1.2, 1.0, 0.4], drift: [0.07, 0, 0] },
  {
    radius: 13.2,
    tube: 0.16,
    metal: "silver",
    tilt: [1.85, 2.05, 0.7],
    drift: [0, 0, 0.035],
    sway: { axis: 1, amplitude: 0.28, rate: 0.1 },
  },
] as const;

/** Index of the ring that carries the ticks. */
const TICK_RING = RINGS.length - 1;

/** Small bodies on tilted circular orbits around the star. */
const MOONS = [
  { radius: 0.55, orbit: 18, tilt: [0.85, 0, 0.35], speed: 0.22 },
  { radius: 0.34, orbit: 22.5, tilt: [-0.6, 0, 0.75], speed: -0.15 },
] as const;

/**
 * Home: a plasma star lit like a sun — a warm point light at its centre — with
 * three thin metal rings tumbling around it (each with a hairline emissive
 * twin), 96 ticks riding the outer one, and two small moons on tilted orbits.
 * Sits at the origin; the camera station looks at it from the front.
 */
export function createCoreRegion(options: { reduced: boolean }): Region {
  const group = new Group();

  // ── Star ───────────────────────────────────────────────────────────────
  const plasma = new ShaderMaterial({
    vertexShader: PLASMA_VERTEX,
    fragmentShader: PLASMA_FRAGMENT,
    uniforms: { uTime: { value: 0 }, uHeat: { value: 0.35 } },
    defines: { OCTAVES: 3 },
  });
  const star = new Mesh(new SphereGeometry(STAR_RADIUS, 64, 48), plasma);
  group.add(star);

  // Warm halo: a bright amber core falling to a faint ember haze. Additive, so
  // the rings behind it pick the glow up and the ones in front stay crisp.
  const glow = new Sprite(
    new SpriteMaterial({
      map: createRadialGradientTexture([
        [0, 255, 205, 140, 0.95],
        [0.12, 255, 165, 85, 0.6],
        [0.26, 255, 128, 52, 0.26],
        [0.5, 255, 104, 40, 0.08],
        [1, 255, 100, 40, 0],
      ]),
      blending: AdditiveBlending,
      transparent: true,
      depthWrite: false,
      fog: false,
    }),
  );
  glow.scale.setScalar(HALO_SCALE);
  group.add(glow);

  // The star is the light of this scene: it is what puts the copper glints on
  // the rings and the lit crescents on the moons. It must never be hidden or
  // removed (the light count is part of every lit material's shader program),
  // and its range stops well short of the next scene.
  const sunlight = new PointLight(new Color("#ffb36b"), 320, 80, 1.6);
  group.add(sunlight);

  // ── Rings ──────────────────────────────────────────────────────────────
  const metals = {
    silver: new MeshStandardMaterial({
      color: new Color("#d8d0c2"),
      metalness: 1,
      roughness: 0.28,
      envMapIntensity: 1.4,
    }),
    copper: new MeshStandardMaterial({
      color: new Color("#c98d55"),
      metalness: 1,
      roughness: 0.34,
      envMapIntensity: 1.2,
    }),
  };
  const hairline = new MeshBasicMaterial({ color: new Color("#ffd3a0"), fog: false });

  const rings: { group: Group; spec: RingSpec }[] = [];
  for (const spec of RINGS) {
    const ring = new Group();
    ring.add(new Mesh(new TorusGeometry(spec.radius, spec.tube, 14, 240), metals[spec.metal]));
    ring.add(new Mesh(new TorusGeometry(spec.radius - 0.34, 0.02, 6, 240), hairline));
    group.add(ring);
    rings.push({ group: ring, spec });
  }

  // ── Ticks: one InstancedMesh = one draw call, parented to the outer ring ─
  const outer = RINGS[TICK_RING];
  const tickMaterial = new MeshStandardMaterial({ color: new Color("#ffffff"), metalness: 0.85, roughness: 0.42 });
  const ticks = new InstancedMesh(new BoxGeometry(0.07, 0.62, 0.07), tickMaterial, TICK_COUNT);
  const dummy = new Object3D();
  const base = new Color("#9a9386");
  const accent = new Color("#ffcf9e");
  for (let i = 0; i < TICK_COUNT; i++) {
    const a = (i / TICK_COUNT) * Math.PI * 2;
    const major = i % 8 === 0;
    const length = major ? 1.9 : 1;
    // They stand on the ring's outer edge and point away from the star.
    const r = outer.radius + outer.tube + 0.04 + 0.31 * length;
    dummy.position.set(Math.cos(a) * r, Math.sin(a) * r, 0);
    dummy.rotation.set(0, 0, a - Math.PI / 2);
    dummy.scale.set(1, length, 1);
    dummy.updateMatrix();
    ticks.setMatrixAt(i, dummy.matrix);
    ticks.setColorAt(i, major ? accent : base);
  }
  ticks.instanceMatrix.needsUpdate = true;
  if (ticks.instanceColor) ticks.instanceColor.needsUpdate = true;
  rings[TICK_RING].group.add(ticks);

  // ── Moons ──────────────────────────────────────────────────────────────
  const moonMaterial = new MeshStandardMaterial({ color: new Color("#a8b6cc"), metalness: 0.2, roughness: 0.6 });
  const orbits = MOONS.map((moon) => {
    const plane = new Group();
    plane.rotation.set(moon.tilt[0], moon.tilt[1], moon.tilt[2]);
    const turn = new Group();
    const body = new Mesh(new SphereGeometry(moon.radius, 24, 16), moonMaterial);
    body.position.x = moon.orbit;
    turn.add(body);
    plane.add(turn);
    group.add(plane);
    return { turn, speed: moon.speed };
  });

  let heat = 0.35;
  const station = {
    position: new Vector3(0, 4, 44),
    target: new Vector3(0, 0, 0),
    offset: -9,
    offsetNarrow: 0,
    mood: SECTOR_MOODS.home,
  };

  return {
    group,
    stations: { home: station },
    emitter: new Vector3(0, 0, 0),

    update(t, active, dt) {
      plasma.uniforms.uTime.value = t;
      const goal = active ? 1 : 0.35;
      heat = options.reduced ? goal : heat + (goal - heat) * (1 - Math.exp(-dt * 2));
      plasma.uniforms.uHeat.value = heat;
      glow.material.opacity = 0.7 + heat * 0.2 + Math.sin(t * 0.7) * 0.06;
      star.rotation.y = t * 0.05;

      // Pose = resting tilt + drift·t (+ sway): a pure function of time, so the
      // rings never accumulate error and a paused frame is reproducible.
      for (const { group: ring, spec } of rings) {
        let x = spec.tilt[0] + spec.drift[0] * t;
        let y = spec.tilt[1] + spec.drift[1] * t;
        let z = spec.tilt[2] + spec.drift[2] * t;
        if (spec.sway) {
          const sway = Math.sin(t * spec.sway.rate) * spec.sway.amplitude;
          if (spec.sway.axis === 0) x += sway;
          else if (spec.sway.axis === 1) y += sway;
          else z += sway;
        }
        ring.rotation.set(x, y, z);
      }
      for (const orbit of orbits) orbit.turn.rotation.y = t * orbit.speed;
    },

    setQuality(tier: QualityTier) {
      const octaves = Math.min(tier.octaves + 1, 4); // the star is the hero: one more octave than the sky
      if (plasma.defines.OCTAVES !== octaves) {
        plasma.defines.OCTAVES = octaves;
        plasma.needsUpdate = true;
      }
    },

    dispose() {
      disposeObject(group);
      group.clear();
    },
  };
}
