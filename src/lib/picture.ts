// Pure helpers for `<picture>` markup built from an `OptimizedImage`
// (see scripts/optimize-images.mjs). No React, so they are unit-tested.

import type { OptimizedImage } from "../data/types";

export type PictureFormat = "avif" | "webp";

/** `/img/projects/x-800.avif 800w, /img/projects/x-1200.avif 1200w` */
export function buildSrcSet(
  image: Pick<OptimizedImage, "src" | "widths">,
  format: PictureFormat,
): string {
  return image.widths.map((w) => `${image.src}-${w}.${format} ${w}w`).join(", ");
}

/** The widest variant: the `src` fallback for browsers that ignore `srcset`. */
export function fallbackSrc(
  image: Pick<OptimizedImage, "src" | "widths">,
  format: PictureFormat = "webp",
): string {
  return `${image.src}-${image.widths[image.widths.length - 1]}.${format}`;
}
