import { ImageResponse } from "next/og";
import sharp from "sharp";
import { getTranslations } from "next-intl/server";
import { INK, SITE_LOCALES, isSiteLocale } from "@lib/site";

// Open Graph / Twitter card, 1200×630, one per locale: /og/en and /og/pt.
// Prerendered at build time (no runtime cost) and drawn with the site's own
// palette. Text comes from `Meta.*`, so a copy change needs no design change.
//
// `ImageResponse` emits a ~300 KB truecolour PNG; the smooth gradients quantise
// well, so the result is re-encoded as a palette PNG (~60 KB, under the ~100 KB
// budget of T30) with `sharp` — which is why `sharp` is a runtime dependency.

export const dynamic = "force-static";

export function generateStaticParams() {
  return SITE_LOCALES.map((locale) => ({ locale }));
}

const W = 1200;
const H = 630;
const SOLAR = "#ff7a59";
const ION = "#7da2ff";
const STAR = "#eceaf3";

/** Deterministic pseudo-random stars: the card must not change between builds. */
function stars(count: number) {
  let seed = 7;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  return Array.from({ length: count }, (_, i) => ({
    key: i,
    x: Math.round(rnd() * W),
    y: Math.round(rnd() * H),
    r: 1 + Math.round(rnd() * 2),
    o: 0.25 + rnd() * 0.6,
  }));
}

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ locale: string }> }
) {
  const { locale } = await params;
  if (!isSiteLocale(locale)) return new Response("Not found", { status: 404 });
  const t = await getTranslations({ locale, namespace: "Meta" });

  const card = new ImageResponse(
    (
      <div
        style={{
          width: W,
          height: H,
          display: "flex",
          position: "relative",
          background: INK,
          color: STAR,
          overflow: "hidden",
        }}
      >
        {/* Warm sun, top right */}
        <div
          style={{
            position: "absolute",
            right: -120,
            top: -160,
            width: 760,
            height: 760,
            borderRadius: 760,
            background: `radial-gradient(circle, ${SOLAR}99 0%, ${SOLAR}33 38%, transparent 68%)`,
          }}
        />
        {/* Cool glow, bottom left */}
        <div
          style={{
            position: "absolute",
            left: -220,
            bottom: -300,
            width: 800,
            height: 800,
            borderRadius: 800,
            background: `radial-gradient(circle, ${ION}66 0%, ${ION}22 40%, transparent 68%)`,
          }}
        />
        {/* Orbits */}
        <div
          style={{
            position: "absolute",
            right: 40,
            top: 20,
            width: 520,
            height: 520,
            borderRadius: 520,
            border: `2px solid ${STAR}38`,
          }}
        />
        <div
          style={{
            position: "absolute",
            right: 130,
            top: 110,
            width: 340,
            height: 340,
            borderRadius: 340,
            border: `2px solid ${STAR}24`,
          }}
        />
        <div
          style={{
            position: "absolute",
            right: 98,
            top: 262,
            width: 22,
            height: 22,
            borderRadius: 22,
            background: STAR,
            boxShadow: `0 0 36px 10px ${SOLAR}`,
          }}
        />
        {stars(70).map((s) => (
          <div
            key={s.key}
            style={{
              position: "absolute",
              left: s.x,
              top: s.y,
              width: s.r,
              height: s.r,
              borderRadius: s.r,
              background: STAR,
              opacity: s.o,
            }}
          />
        ))}

        <div
          style={{
            position: "absolute",
            left: 72,
            bottom: 72,
            display: "flex",
            flexDirection: "column",
          }}
        >
          <div
            style={{
              display: "flex",
              fontSize: 26,
              letterSpacing: 6,
              textTransform: "uppercase",
              color: SOLAR,
              marginBottom: 22,
            }}
          >
            {t("jobTitle")}
          </div>
          <div
            style={{
              display: "flex",
              fontSize: 104,
              fontWeight: 800,
              lineHeight: 1,
              letterSpacing: -3,
            }}
          >
            {t("siteName")}
          </div>
          <div
            style={{
              display: "flex",
              fontSize: 30,
              marginTop: 28,
              color: `${STAR}b8`,
            }}
          >
            Next.js · Expo · TypeScript · three.js
          </div>
        </div>
      </div>
    ),
    { width: W, height: H }
  );

  const png = await sharp(Buffer.from(await card.arrayBuffer()))
    .png({ palette: true, colours: 256, dither: 1, effort: 10 })
    .toBuffer();

  return new Response(new Uint8Array(png), {
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800",
    },
  });
}
