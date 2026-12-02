import type { OptimizedImage } from "@data/types";
import { buildSrcSet, fallbackSrc } from "@lib/picture";

interface PictureProps {
  image: OptimizedImage;
  alt: string;
  /** What `sizes` the layout gives the image, e.g. "(max-width: 900px) 100vw, 880px". */
  sizes: string;
  className?: string;
  loading?: "lazy" | "eager";
}

/**
 * AVIF + WebP at several widths, with the intrinsic `width`/`height` so the
 * layout never shifts. The files are produced ahead of time by
 * `pnpm run optimize:images`, so `next/image`'s on-demand optimizer would only
 * repeat that work (and tie the site to a host that runs it): plain `<picture>`
 * is the deliberate choice here (ARCHITECTURE §13).
 */
export default function Picture({
  image,
  alt,
  sizes,
  className,
  loading = "lazy",
}: PictureProps) {
  return (
    <picture>
      <source type="image/avif" srcSet={buildSrcSet(image, "avif")} sizes={sizes} />
      <img
        className={className}
        src={fallbackSrc(image)}
        srcSet={buildSrcSet(image, "webp")}
        sizes={sizes}
        width={image.width}
        height={image.height}
        alt={alt}
        loading={loading}
        decoding="async"
      />
    </picture>
  );
}
