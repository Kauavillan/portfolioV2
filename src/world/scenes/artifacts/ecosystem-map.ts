import {
  AdditiveBlending,
  BufferGeometry,
  CircleGeometry,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  Path,
  Points,
  PointsMaterial,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from "three";
import { createRng } from "../../util/rng";
import { disposeObject } from "../../util/dispose";
import { approach } from "../../util/ease";
import { createHitProxy, type Artifact, type ArtifactDef, type ArtifactOptions } from "./types";

// ── The map behind the network ───────────────────────────────────────────
const MAP_RADIUS = 12.5;
const MAP_DEPTH = -4;
const MAP_CELLS = 56;
const MAP_LEVELS = 9;

// ── The network ──────────────────────────────────────────────────────────
const HUB_RADIUS = 1.9;
const SAT_RADIUS = 1.3;
const RING_RADIUS = 4.4;
/**
 * The scene's light is dim next to InIn's flat, vivid palette: the nodes' diffuse colors are
 * pushed past 1 (instance colors are floats) so an orange node still reads orange, not brown.
 */
const NODE_GAIN = 2.4;

/**
 * The five kinds of actor InIn tracks, in its own colors: organizations, people,
 * projects, events and opportunities. `angle` is degrees counter-clockwise from +x.
 */
const SATELLITES = [
  { color: "#1a90e6", angle: 90, distance: 7.2, z: 0.4 },
  { color: "#e04a5e", angle: 30, distance: 6.8, z: -0.3 },
  { color: "#7b5ce6", angle: -34, distance: 6.5, z: 0.2 },
  { color: "#17a15c", angle: -93, distance: 6.8, z: -0.2 },
  { color: "#f28c0f", angle: -150, distance: 6.4, z: 0.3 },
] as const;

/** Smaller nodes at the edge of the network, each linked to the node it hangs from (-1 = the hub). */
const DOTS = [
  { color: "#7b5ce6", x: -3.4, y: 6.4, z: -0.8, r: 0.4, from: 0 },
  { color: "#f28c0f", x: -5.5, y: 3.4, z: 0.6, r: 0.55, from: 4 },
  { color: "#6fb6ff", x: -3.9, y: 0, z: 0.3, r: 0.5, from: -1 },
  { color: "#17a15c", x: 3.8, y: 9.6, z: -0.6, r: 0.45, from: 0 },
  { color: "#17a15c", x: 7.9, y: -0.5, z: 0.4, r: 0.5, from: 1 },
  { color: "#e04a5e", x: 2.7, y: -5.5, z: 0.5, r: 0.4, from: 3 },
  { color: "#6fb6ff", x: 8.2, y: -5.8, z: -0.4, r: 0.4, from: 2 },
] as const;

/** Pairs of satellites that are linked to each other as well as to the hub. */
const CROSS_LINKS = [
  [0, 1],
  [1, 2],
  [2, 3],
  [4, 0],
] as const;

/** Links that carry a spark: the five spokes and three of the outer links (dot indices). */
const SPARK_DOTS = [3, 4, 6] as const;

/** A seeded 2D field of rolling hills: value noise, three octaves. */
function makeField(rng: () => number): (x: number, y: number) => number {
  const SIZE = 32;
  const lattice = Float32Array.from({ length: SIZE * SIZE }, () => rng());
  const wrap = (n: number) => ((n % SIZE) + SIZE) % SIZE;
  const at = (i: number, j: number) => lattice[wrap(j) * SIZE + wrap(i)];
  const smooth = (t: number) => t * t * (3 - 2 * t);
  const noise = (x: number, y: number) => {
    const i = Math.floor(x);
    const j = Math.floor(y);
    const fx = smooth(x - i);
    const fy = smooth(y - j);
    const bottom = at(i, j) + (at(i + 1, j) - at(i, j)) * fx;
    const top = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * fx;
    return bottom + (top - bottom) * fy;
  };
  return (x, y) => {
    const u = x * 0.16 + 8;
    const v = y * 0.16 + 8;
    return noise(u, v) + 0.5 * noise(u * 2.1 + 3.7, v * 2.1 + 1.3) + 0.25 * noise(u * 4.3 + 9.1, v * 4.3 + 5.9);
  };
}

/**
 * Topographic contour lines of `field` over a disc of `MAP_RADIUS`, by marching squares,
 * as one `LineSegments` geometry. Vertex colors fade to black towards the rim: with
 * additive blending black is invisible, so the map melts into the sky.
 */
function contours(field: (x: number, y: number) => number, tint: Color): BufferGeometry {
  const n = MAP_CELLS;
  const step = (MAP_RADIUS * 2) / n;
  const coord = (i: number) => -MAP_RADIUS + i * step;
  const heights = new Float32Array((n + 1) * (n + 1));
  let lo = Infinity;
  let hi = -Infinity;
  for (let j = 0; j <= n; j++) {
    for (let i = 0; i <= n; i++) {
      const h = field(coord(i), coord(j));
      heights[j * (n + 1) + i] = h;
      lo = Math.min(lo, h);
      hi = Math.max(hi, h);
    }
  }

  const positions: number[] = [];
  const colors: number[] = [];
  const push = (x: number, y: number) => {
    const rim = Math.hypot(x, y) / MAP_RADIUS;
    const t = Math.min(1, Math.max(0, (rim - 0.5) / 0.5));
    const fade = 1 - t * t * (3 - 2 * t);
    positions.push(x, y, 0);
    colors.push(tint.r * fade, tint.g * fade, tint.b * fade);
  };

  for (let k = 0; k < MAP_LEVELS; k++) {
    const level = lo + ((k + 0.5) / MAP_LEVELS) * (hi - lo);
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const x0 = coord(i);
        const y0 = coord(j);
        if (Math.hypot(x0 + step / 2, y0 + step / 2) > MAP_RADIUS) continue;
        // Corners a b / d c, counter-clockwise from the bottom-left.
        const va = heights[j * (n + 1) + i];
        const vb = heights[j * (n + 1) + i + 1];
        const vc = heights[(j + 1) * (n + 1) + i + 1];
        const vd = heights[(j + 1) * (n + 1) + i];
        const index = (va > level ? 1 : 0) | (vb > level ? 2 : 0) | (vc > level ? 4 : 0) | (vd > level ? 8 : 0);
        if (index === 0 || index === 15) continue;

        // Where the level crosses the edges a-b, b-c, c-d and d-a.
        const edge = (e: number): [number, number] => {
          switch (e) {
            case 0:
              return [x0 + (step * (level - va)) / (vb - va), y0];
            case 1:
              return [x0 + step, y0 + (step * (level - vb)) / (vc - vb)];
            case 2:
              return [x0 + step - (step * (level - vc)) / (vd - vc), y0 + step];
            default:
              return [x0, y0 + step - (step * (level - vd)) / (va - vd)];
          }
        };
        const segment = (e1: number, e2: number) => {
          push(...edge(e1));
          push(...edge(e2));
        };
        switch (index) {
          case 1:
          case 14:
            segment(3, 0);
            break;
          case 2:
          case 13:
            segment(0, 1);
            break;
          case 3:
          case 12:
            segment(3, 1);
            break;
          case 4:
          case 11:
            segment(1, 2);
            break;
          case 6:
          case 9:
            segment(0, 2);
            break;
          case 7:
          case 8:
            segment(3, 2);
            break;
          case 5:
            segment(3, 0);
            segment(1, 2);
            break;
          default: // 10
            segment(0, 1);
            segment(2, 3);
        }
      }
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  return geometry;
}

/** A map pin as one flat shape: a teardrop with a round hole. */
function pinGeometry(): ShapeGeometry {
  const r = 0.62;
  const cy = 0.35;
  const tip = -1.05;
  // The tangent from the tip touches the head at 63.7° from the line to the tip.
  const half = Math.acos(r / (cy - tip));
  const shape = new Shape();
  shape.moveTo(0, tip);
  shape.lineTo(Math.cos(-Math.PI / 2 + half) * r, cy + Math.sin(-Math.PI / 2 + half) * r);
  shape.absarc(0, cy, r, -Math.PI / 2 + half, (3 * Math.PI) / 2 - half, false);
  shape.lineTo(0, tip);
  const hole = new Path();
  hole.absarc(0, cy, 0.25, 0, Math.PI * 2, true);
  shape.holes.push(hole);
  return new ShapeGeometry(shape, 24);
}

interface Spark {
  from: Vector3;
  to: Vector3;
  phase: number;
  speed: number;
}

/**
 * InIn: an ecosystem network over a topographic map. A blue hub with a map pin sits in
 * the middle; five nodes in the colors of InIn's actor types (organizations, people,
 * projects, events, opportunities) hang from it with smaller nodes beyond, and sparks run
 * along the links. Behind it, contour lines of a rolling terrain, which the network
 * drifts in front of. Nine draw calls.
 */
function create({ colors, reduced, seed }: ArtifactOptions): Artifact {
  const rng = createRng(seed + 211);
  const group = new Group();
  const map = new Group();
  const net = new Group();
  group.add(map, net);
  map.position.z = MAP_DEPTH;

  const light = colors.b.clone().lerp(new Color("#ffffff"), 0.35);
  const spark = colors.a.clone().lerp(new Color("#ffffff"), 0.45);

  // ── Map ────────────────────────────────────────────────────────────────
  map.add(
    new LineSegments(
      contours(makeField(rng), light),
      new LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.42,
        blending: AdditiveBlending,
        depthWrite: false,
      }),
    ),
  );

  // ── Nodes ──────────────────────────────────────────────────────────────
  const hubPosition = new Vector3(0, 0, 0);
  const satPositions = SATELLITES.map(({ angle, distance, z }) => {
    const a = (angle * Math.PI) / 180;
    return new Vector3(Math.cos(a) * distance, Math.sin(a) * distance, z);
  });
  const dotPositions = DOTS.map(({ x, y, z }) => new Vector3(x, y, z));
  const nodeOf = (index: number) => (index < 0 ? hubPosition : satPositions[index]);

  const hub = new Mesh(
    new SphereGeometry(HUB_RADIUS, 48, 32),
    new MeshStandardMaterial({
      color: colors.b.clone(),
      emissive: colors.b.clone(),
      emissiveIntensity: 0.5,
      metalness: 0.2,
      roughness: 0.35,
    }),
  );
  const pin = new Mesh(
    pinGeometry(),
    new MeshBasicMaterial({ color: new Color("#ffffff"), side: DoubleSide }),
  );
  pin.position.set(0, -0.15, HUB_RADIUS + 0.08);
  pin.scale.setScalar(1.15);
  net.add(hub, pin);

  const dummy = new Object3D();
  const tint = new Color();

  const satMesh = new InstancedMesh(
    new SphereGeometry(1, 32, 20),
    new MeshStandardMaterial({ color: new Color("#ffffff"), metalness: 0.2, roughness: 0.4 }),
    SATELLITES.length,
  );
  const haloMesh = new InstancedMesh(
    new CircleGeometry(1, 48),
    new MeshBasicMaterial({
      color: new Color("#ffffff"),
      transparent: true,
      opacity: 0.22,
      blending: AdditiveBlending,
      depthWrite: false,
    }),
    SATELLITES.length + 1,
  );
  const dotMesh = new InstancedMesh(
    new SphereGeometry(1, 16, 12),
    new MeshStandardMaterial({ color: new Color("#ffffff"), metalness: 0.1, roughness: 0.5 }),
    DOTS.length,
  );

  SATELLITES.forEach(({ color }, i) => {
    dummy.position.copy(satPositions[i]);
    dummy.scale.setScalar(SAT_RADIUS);
    dummy.updateMatrix();
    satMesh.setMatrixAt(i, dummy.matrix);
    satMesh.setColorAt(i, tint.set(color).multiplyScalar(NODE_GAIN));

    dummy.position.z -= 0.5;
    dummy.scale.setScalar(SAT_RADIUS * 1.75);
    dummy.updateMatrix();
    haloMesh.setMatrixAt(i, dummy.matrix);
    haloMesh.setColorAt(i, tint.set(color));
  });
  // The hub's own halo is the last instance.
  dummy.position.set(0, 0, -0.6);
  dummy.scale.setScalar(HUB_RADIUS * 1.7);
  dummy.updateMatrix();
  haloMesh.setMatrixAt(SATELLITES.length, dummy.matrix);
  haloMesh.setColorAt(SATELLITES.length, colors.b);

  DOTS.forEach(({ color, r }, i) => {
    dummy.position.copy(dotPositions[i]);
    dummy.scale.setScalar(r);
    dummy.updateMatrix();
    dotMesh.setMatrixAt(i, dummy.matrix);
    dotMesh.setColorAt(i, tint.set(color).multiplyScalar(NODE_GAIN));
  });
  for (const mesh of [satMesh, haloMesh, dotMesh]) {
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }
  net.add(haloMesh, satMesh, dotMesh);

  // ── Links ──────────────────────────────────────────────────────────────
  const linkBuffer: number[] = [];
  const link = (a: Vector3, b: Vector3) => linkBuffer.push(a.x, a.y, a.z, b.x, b.y, b.z);
  satPositions.forEach((p) => link(hubPosition, p));
  for (const [a, b] of CROSS_LINKS) link(satPositions[a], satPositions[b]);
  DOTS.forEach(({ from }, i) => link(nodeOf(from), dotPositions[i]));
  const linkGeometry = new BufferGeometry();
  linkGeometry.setAttribute("position", new Float32BufferAttribute(linkBuffer, 3));
  net.add(
    new LineSegments(
      linkGeometry,
      new LineBasicMaterial({ color: light, transparent: true, opacity: 0.55 }),
    ),
  );

  // The big faint ring round the hub.
  const ring = new Mesh(
    new TorusGeometry(RING_RADIUS, 0.04, 6, 128),
    new MeshBasicMaterial({ color: light, transparent: true, opacity: 0.5 }),
  );
  ring.position.z = -0.2;
  net.add(ring);

  // ── Sparks along the links ─────────────────────────────────────────────
  const sparks: Spark[] = [
    ...satPositions.map((to) => ({ from: hubPosition, to })),
    ...SPARK_DOTS.map((i) => ({ from: nodeOf(DOTS[i].from), to: dotPositions[i] })),
  ].map((ends, i, all) => ({
    ...ends,
    phase: i / all.length + rng() * 0.1,
    speed: 0.16 + (i % 3) * 0.05,
  }));
  const sparkGeometry = new BufferGeometry();
  const sparkPositions = new Float32BufferAttribute(new Float32Array(sparks.length * 3), 3);
  sparkPositions.setUsage(DynamicDrawUsage);
  sparkGeometry.setAttribute("position", sparkPositions);
  const sparkPoints = new Points(
    sparkGeometry,
    new PointsMaterial({
      color: spark,
      size: 0.55,
      sizeAttenuation: true,
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
    }),
  );
  // The geometry's bounds are those of its first frame; the sparks roam the whole network.
  sparkPoints.frustumCulled = false;
  net.add(sparkPoints);

  group.add(createHitProxy(10.5));

  const at = new Vector3();
  let energy = 0;
  let travelled = 0;
  const pose = (t: number, dt: number) => {
    group.rotation.y = 0.12 + Math.sin(t * 0.13) * 0.14;
    group.rotation.x = Math.sin(t * 0.09) * 0.04;
    net.rotation.z = Math.sin(t * 0.17) * 0.07;
    ring.rotation.z = t * 0.06;
    ring.scale.setScalar(1 + Math.sin(t * 0.9) * 0.025 * energy);
    hub.scale.setScalar(1 + Math.sin(t * 1.6) * 0.03 * energy);

    // Sparks run faster while the project is in focus.
    travelled += dt * (0.7 + 1.3 * energy);
    sparks.forEach((s, i) => {
      const u = (travelled * s.speed + s.phase) % 1;
      at.lerpVectors(s.from, s.to, u);
      sparkPositions.setXYZ(i, at.x, at.y, at.z);
    });
    sparkPositions.needsUpdate = true;
  };
  pose(0, 0);

  return {
    group,

    update(t, active, dt) {
      energy = approach(energy, active ? 1 : 0, 2, dt, reduced);
      pose(t, reduced ? 0 : dt);
    },

    dispose() {
      disposeObject(group);
      group.clear();
    },
  };
}

export const ecosystemMap: ArtifactDef = { create };
