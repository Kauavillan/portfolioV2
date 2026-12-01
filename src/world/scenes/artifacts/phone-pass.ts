import {
  AdditiveBlending,
  Color,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Shape,
  ShapeGeometry,
  ShaderMaterial,
  TorusGeometry,
  type Texture,
} from "three";
import { PASS_FRAGMENT, PASS_VERTEX } from "../../shaders/pass";
import { disposeObject } from "../../util/dispose";
import { approach } from "../../util/ease";
import { createSpring, isSettled, stepSpring } from "../../util/spring";
import {
  STACK_GAP,
  STACK_SCALE,
  focusOf,
  nearestSlot,
  slotYs,
  yAt,
} from "./stack-layout";
import { createHitProxy, type Artifact, type ArtifactColors, type ArtifactDef, type ArtifactOptions } from "./types";

const WIDTH = 8.8;
const HEIGHT = 14;
const RADIUS = 1.2;
const DEPTH = 0.5;
const BEVEL = 0.12;
const RIPPLES = 3;

// The selection frame of a pass with more than one app (all in world units, at the
// selected card's size): the gap to the card, the width of the line, and how far a
// fast-moving frame stretches along its travel.
const FRAME_GAP = 0.3;
const FRAME_LINE = 0.22;
const FRAME_STRETCH = 0.08;
const FRAME_MAX_STRETCH = 0.3;
/** How far the selected card steps towards the camera, and how its size changes with focus. */
const FOCUS_LIFT = 1.2;
const SIZE_IDLE = 0.94;
const SIZE_FOCUSED = 1.04;

const WHITE = new Color(1, 1, 1);

function roundedRect(w: number, h: number, r: number): Shape {
  const x = -w / 2;
  const y = -h / 2;
  const s = new Shape();
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

/** A rounded-rectangle outline: the outer shape with the inner one cut out. */
function roundedFrame(w: number, h: number, r: number, line: number): Shape {
  const outer = roundedRect(w + 2 * line, h + 2 * line, r + line);
  outer.holes.push(roundedRect(w, h, r));
  return outer;
}

interface Card {
  /** Placed, scaled and lifted by the selection. */
  slot: Group;
  /** Sways on its own inside the slot. */
  card: Group;
  foil: ShaderMaterial;
  phase: number;
}

/**
 * Magipass: a holographic pass card floating above a ripple of NFC rings.
 * Three draw calls for the card (body, foil, rim) plus one per ripple.
 *
 * With `variants` (Saideira), one card per app is stacked in a column, the project's
 * own on top, and a glowing frame marks the selected app. `setVariant` springs the
 * frame to the other card, stretching a little along the way, while the selected card
 * steps forward and brightens and the others recede and dim. The ripples take the
 * selected app's colors. Without variants nothing of this exists: one card, full size.
 */
function create({ colors, reduced, variants = [] }: ArtifactOptions): Artifact {
  const palette: readonly ArtifactColors[] = [colors, ...variants];
  const count = palette.length;
  const multi = count > 1;
  const cardScale = multi ? STACK_SCALE : 1;
  const ys = slotYs(count, HEIGHT, cardScale, STACK_GAP);

  const group = new Group();

  // One geometry for every card: they differ only in material and in where they stand.
  const bodyGeometry = new ExtrudeGeometry(roundedRect(WIDTH, HEIGHT, RADIUS), {
    depth: DEPTH,
    bevelEnabled: true,
    bevelSize: BEVEL,
    bevelThickness: BEVEL,
    bevelSegments: 3,
    curveSegments: 10,
  });
  bodyGeometry.translate(0, 0, -DEPTH / 2);
  const faceGeometry = new ShapeGeometry(roundedRect(WIDTH - 0.5, HEIGHT - 0.5, RADIUS - 0.2), 10);

  const cards: Card[] = palette.map((pair, i) => {
    const slot = new Group();
    const card = new Group();
    slot.add(card);

    card.add(
      new Mesh(
        bodyGeometry,
        new MeshStandardMaterial({ color: new Color("#141a3a"), metalness: 0.7, roughness: 0.3 }),
      ),
    );
    const foil = new ShaderMaterial({
      vertexShader: PASS_VERTEX,
      fragmentShader: PASS_FRAGMENT,
      uniforms: {
        uTime: { value: 0 },
        uActive: { value: 0 },
        uDim: { value: 0 },
        uHasMap: { value: 0 },
        uMap: { value: null },
        uColorA: { value: pair.a.clone() },
        uColorB: { value: pair.b.clone() },
      },
    });
    const face = new Mesh(faceGeometry, foil);
    face.position.z = DEPTH / 2 + BEVEL + 0.01;
    card.add(face);

    // The solid the picker hits: it stays put while the card sways, and it knows which app it is.
    slot.add(createHitProxy([WIDTH + 0.8, HEIGHT + 0.8, 3]));
    slot.traverse((object) => {
      object.userData.variantIndex = i;
    });

    group.add(slot);
    return { slot, card, foil, phase: i * 1.7 };
  });

  // Ripples: thin additive rings that expand and fade behind the cards.
  const rippleGeometry = new TorusGeometry(5.2, 0.05, 6, 96);
  const ripples: Mesh<TorusGeometry, MeshBasicMaterial>[] = [];
  for (let i = 0; i < RIPPLES; i++) {
    const ripple = new Mesh(
      rippleGeometry,
      new MeshBasicMaterial({
        color: colors.a.clone().lerp(colors.b, i / RIPPLES),
        blending: AdditiveBlending,
        transparent: true,
        depthWrite: false,
        opacity: 0.4,
      }),
    );
    ripple.position.z = -1.4;
    group.add(ripple);
    ripples.push(ripple);
  }
  // A column of cards is taller than one: the rings grow to still frame all of it.
  const rippleSize = multi ? 1.4 : 1;

  // The selection frame.
  const frameGeometry = multi
    ? new ShapeGeometry(
        roundedFrame(
          WIDTH * cardScale * SIZE_FOCUSED + 2 * FRAME_GAP,
          HEIGHT * cardScale * SIZE_FOCUSED + 2 * FRAME_GAP,
          RADIUS * cardScale + FRAME_GAP,
          FRAME_LINE,
        ),
        10,
      )
    : null;
  const frame = frameGeometry
    ? new Mesh(
        frameGeometry,
        new MeshBasicMaterial({
          color: colors.a.clone(),
          blending: AdditiveBlending,
          transparent: true,
          depthWrite: false,
          opacity: 0,
        }),
      )
    : null;
  if (frame) {
    frame.position.z = 0.6;
    frame.raycast = () => {}; // an indicator, never a click target
    group.add(frame);
  }

  // `pos` is the selection as a fractional slot index; the spring chases `target`.
  const selection = createSpring(0);
  let target = 0;

  let energy = 0;
  const swayY = new Array<number>(count).fill(0);
  const bob = new Array<number>(count).fill(0);
  const mixA = new Color();
  const mixB = new Color();
  const frameColor = new Color();

  /** The mood pair of a point between two apps, written into `mixA` / `mixB`. */
  const mixAt = (pos: number) => {
    const i = Math.max(0, Math.min(count - 2, Math.floor(pos)));
    const f = Math.max(0, Math.min(1, pos - i));
    const from = palette[i];
    const to = palette[Math.min(count - 1, i + 1)];
    mixA.lerpColors(from.a, to.a, f);
    mixB.lerpColors(from.b, to.b, f);
  };

  const pose = (t: number) => {
    const amplitude = multi ? 0.22 : 0.34;
    cards.forEach(({ card, phase }, i) => {
      const focus = multi ? focusOf(i, selection.value) : 1;
      // The unselected cards keep swaying, only less.
      const live = multi ? 0.35 + 0.65 * focus : 1;
      swayY[i] = 0.2 + Math.sin(t * 0.45 + phase) * amplitude * (0.5 + 0.5 * energy * live);
      bob[i] = Math.sin(t * 0.6 + phase) * 0.3;
      card.rotation.y = swayY[i];
      card.rotation.x = Math.sin(t * 0.31 + 1 + phase) * 0.08;
      card.position.y = bob[i];
    });
  };

  /** Places and lights every card, the frame and the rings for the current `selection`. */
  const compose = (t: number) => {
    const pos = selection.value;
    cards.forEach(({ slot, foil }, i) => {
      const focus = multi ? focusOf(i, pos) : 1;
      slot.position.set(0, ys[i], FOCUS_LIFT * focus * (multi ? 1 : 0));
      slot.scale.setScalar(cardScale * (multi ? SIZE_IDLE + (SIZE_FOCUSED - SIZE_IDLE) * focus : 1));
      foil.uniforms.uTime.value = t;
      foil.uniforms.uActive.value = energy * (multi ? 0.25 + 0.75 * focus : 1);
      foil.uniforms.uDim.value = multi ? 1 - focus : 0;
    });

    mixAt(pos);
    ripples.forEach((ripple, i) => {
      ripple.material.color.copy(mixA).lerp(mixB, i / RIPPLES);
    });

    if (frame) {
      // The frame wears the same sway and bob as the card it surrounds, so they stay concentric.
      let sway = 0;
      let lift = 0;
      cards.forEach((_, i) => {
        const focus = focusOf(i, pos);
        sway += swayY[i] * focus;
        lift += bob[i] * focus;
      });
      const stretch = Math.min(FRAME_MAX_STRETCH, Math.abs(selection.velocity) * FRAME_STRETCH);
      frame.position.y = yAt(ys, pos) + lift;
      frame.rotation.y = sway;
      frame.scale.set(1 - stretch * 0.3, 1 + stretch, 1);
      frameColor.copy(mixA).lerp(WHITE, 0.4);
      frame.material.color.copy(frameColor);
      // Always lit a little, so it reads as "selected" from the first frame; breathes when in focus.
      const pulse = reduced ? 0.8 : 0.72 + 0.18 * Math.sin(t * 2.4);
      frame.material.opacity = pulse * (0.55 + 0.45 * energy);
    }
  };

  const rippleFrame = (t: number) => {
    ripples.forEach((ripple, i) => {
      const phase = reduced ? (i + 0.35) / RIPPLES : (t * 0.35 + i / RIPPLES) % 1;
      ripple.scale.setScalar((0.85 + phase * 0.75) * rippleSize);
      ripple.material.opacity = (1 - phase) * (0.18 + 0.4 * energy);
    });
  };

  pose(0);
  compose(0);
  rippleFrame(0);

  return {
    group,

    update(t, active, dt) {
      energy = approach(energy, active ? 1 : 0, 2.2, dt, reduced);
      if (!isSettled(selection, target)) stepSpring(selection, target, dt, reduced);
      pose(t);
      compose(t);
      rippleFrame(t);
    },

    setTexture(texture: Texture, slot = 0) {
      const foil = cards[slot]?.foil;
      if (!foil) return;
      foil.uniforms.uMap.value = texture;
      foil.uniforms.uHasMap.value = 1;
    },

    setVariant(index: number) {
      target = nearestSlot(count, index);
      // Reduced motion has no frame loop to run the spring: land on it now.
      if (reduced) stepSpring(selection, target, 0, true);
    },

    dispose() {
      disposeObject(group);
      group.clear();
    },
  };
}

export const phonePass: ArtifactDef = { create, wantsTexture: true };
