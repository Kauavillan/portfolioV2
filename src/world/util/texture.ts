import {
  DataTexture,
  LinearFilter,
  RGBAFormat,
  SRGBColorSpace,
  Texture,
  TextureLoader,
  UnsignedByteType,
} from "three";

/** Largest image (px, per side) that may become a texture. */
export const MAX_TEXTURE_SIZE = 1024;

/**
 * Loads a project image as a color texture. Resolves `null` — the artifact then
 * keeps working from geometry and shaders alone — when the image fails to load,
 * the load is aborted, or the image is larger than `MAX_TEXTURE_SIZE` (the
 * large screenshots wait for the optimized variants of T31).
 */
export async function loadProjectTexture(
  src: string,
  anisotropy: number,
  signal?: AbortSignal,
): Promise<Texture | null> {
  try {
    const texture = await new TextureLoader().loadAsync(src);
    const image = texture.image as { width: number; height: number };
    if (signal?.aborted || Math.max(image.width, image.height) > MAX_TEXTURE_SIZE) {
      texture.dispose();
      return null;
    }
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = anisotropy;
    return texture;
  } catch {
    return null;
  }
}

/**
 * Soft radial falloff (white → transparent), computed in JS: no image asset and
 * no 2D canvas (uploading a canvas can force a GPU readback on some browsers).
 */
export function createGlowTexture(size = 128): DataTexture {
  const data = new Uint8Array(size * size * 4);
  const half = (size - 1) / 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const d = Math.hypot(x - half, y - half) / half; // 0 centre → 1 edge
      // Bright core + soft halo, fading to exactly 0 at the edge.
      const falloff = Math.max(0, 1 - d);
      const alpha = Math.pow(falloff, 2.4) * 0.9 + Math.pow(falloff, 8) * 0.1;
      const i = (y * size + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = 255;
      data[i + 3] = Math.round(Math.min(1, alpha) * 255);
    }
  }
  const texture = new DataTexture(data, size, size, RGBAFormat, UnsignedByteType);
  texture.colorSpace = SRGBColorSpace;
  texture.magFilter = texture.minFilter = LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

/** One stop of a radial gradient: `at` 0 = centre → 1 = edge; rgb 0–255, alpha 0–1. */
export type GradientStop = readonly [at: number, r: number, g: number, b: number, a: number];

/**
 * A coloured radial gradient (for a star's halo), piecewise-linear between the
 * stops and computed in JS like `createGlowTexture`. Stops must be ascending in
 * `at`; the last one should have alpha 0 so the sprite has no visible edge.
 */
export function createRadialGradientTexture(stops: readonly GradientStop[], size = 256): DataTexture {
  const data = new Uint8Array(size * size * 4);
  const half = (size - 1) / 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const d = Math.min(1, Math.hypot(x - half, y - half) / half);
      let k = 1;
      while (k < stops.length - 1 && stops[k][0] < d) k++;
      const [d0, r0, g0, b0, a0] = stops[k - 1];
      const [d1, r1, g1, b1, a1] = stops[k];
      const f = d1 > d0 ? Math.min(1, Math.max(0, (d - d0) / (d1 - d0))) : 1;
      const i = (y * size + x) * 4;
      data[i] = Math.round(r0 + (r1 - r0) * f);
      data[i + 1] = Math.round(g0 + (g1 - g0) * f);
      data[i + 2] = Math.round(b0 + (b1 - b0) * f);
      data[i + 3] = Math.round((a0 + (a1 - a0) * f) * 255);
    }
  }
  const texture = new DataTexture(data, size, size, RGBAFormat, UnsignedByteType);
  texture.colorSpace = SRGBColorSpace;
  texture.magFilter = texture.minFilter = LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}
