// Pure layout of a pass that shows more than one app (Magipass + Saideira): a
// column of cards with the first on top. No `three`: unit-tested in plain Node.
//
// `pos` is the selection as a fractional slot index: 0 = first card, 1 = second,
// 0.4 = the frame is 40 % of the way from the first to the second.

/** Each card's size when the pass shows more than one app (a single app keeps full size). */
export const STACK_SCALE = 0.62;
/** Space between two cards (world units). */
export const STACK_GAP = 1.6;

/** Centre y of every slot, first on top, the whole column centred on the origin. */
export function slotYs(count: number, cardHeight: number, scale: number, gap: number): number[] {
  const step = cardHeight * scale + gap;
  return Array.from({ length: count }, (_, i) => ((count - 1) / 2 - i) * step);
}

/**
 * Where a point that sits between slots is. Past either end it carries on along
 * the last segment, so a spring that overshoots visibly overshoots.
 */
export function yAt(ys: readonly number[], pos: number): number {
  if (ys.length < 2) return ys[0] ?? 0;
  const i = Math.max(0, Math.min(ys.length - 2, Math.floor(pos)));
  return ys[i] + (ys[i + 1] - ys[i]) * (pos - i);
}

/** 1 when the selection is exactly on slot `i`, falling to 0 one slot away. */
export function focusOf(i: number, pos: number): number {
  return Math.max(0, 1 - Math.abs(pos - i));
}

/** Index of the slot nearest to `pos`, clamped to the stack. */
export function nearestSlot(count: number, pos: number): number {
  return Math.max(0, Math.min(count - 1, Math.round(pos)));
}
