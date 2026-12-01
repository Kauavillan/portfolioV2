/**
 * A damped spring for things that should settle with a little life instead of
 * stopping dead (the selection frame of a project with more than one app).
 * Pure: no `three`, no DOM, so it is unit-tested in plain Node.
 *
 * Unit mass, so `stiffness` is ω² and the damping ratio is `damping / (2 √stiffness)`.
 * The defaults give ≈ 6 % overshoot and settle in well under a second.
 */
export interface Spring {
  value: number;
  velocity: number;
}

export const SPRING_STIFFNESS = 70;
export const SPRING_DAMPING = 11;

/** Fixed integration step (s): small enough to stay stable at any realistic stiffness. */
const SUBSTEP = 1 / 120;
/** More than this many substeps per call means the tab was stalled: the rest is dropped. */
const MAX_SUBSTEPS = 12;

export const createSpring = (value = 0): Spring => ({ value, velocity: 0 });

/**
 * Advances `spring` towards `target` by `dt` seconds (semi-implicit Euler with
 * substeps, so a long frame cannot make it explode). `instant` (reduced motion)
 * lands on the target at once, with no velocity left over.
 */
export function stepSpring(
  spring: Spring,
  target: number,
  dt: number,
  instant = false,
  stiffness = SPRING_STIFFNESS,
  damping = SPRING_DAMPING,
): void {
  if (instant) {
    spring.value = target;
    spring.velocity = 0;
    return;
  }
  if (!(dt > 0)) return;
  const steps = Math.min(MAX_SUBSTEPS, Math.max(1, Math.ceil(dt / SUBSTEP)));
  const h = Math.min(dt, MAX_SUBSTEPS * SUBSTEP) / steps;
  for (let i = 0; i < steps; i++) {
    spring.velocity += (stiffness * (target - spring.value) - damping * spring.velocity) * h;
    spring.value += spring.velocity * h;
  }
}

/** True once the spring is close enough to `target`, and slow enough, to stop simulating. */
export function isSettled(spring: Spring, target: number, epsilon = 1e-3): boolean {
  return Math.abs(target - spring.value) < epsilon && Math.abs(spring.velocity) < epsilon;
}
